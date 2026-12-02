/**
 * Criterios de aceptación evaluados en cada paso de la simulación.
 * Cada incumplimiento registra el instante, el tramo, la posición,
 * el valor calculado con su unidad y el límite exigido.
 */

import { MAX_BRAKE_DECELERATION } from "../constants.js";

export const CRITERIA = Object.freeze({
  CONTACT: "contact",
  LOOP_CONTACT: "loop-contact",
  MAX_LOAD: "max-load",
  LAUNCH: "launch",
  TRIM: "trim",
  MIN_LOAD: "min-load",
  COMPRESSION: "compression",
  OVERRUN: "overrun",
  REVERSE: "reverse",
  MIN_SPEED: "min-speed",
  TIMEOUT: "timeout"
});

/** Rapidez mínima considerada "en subida" para aplicar el umbral v_mín. */
const CLIMB_SINE_THRESHOLD = 0.05;

/** Distancia mínima recorrida antes de aplicar el umbral v_mín (m). */
const MIN_SPEED_WARMUP_DISTANCE = 0.5;

/**
 * @typedef {Object} ViolationEvent
 * @property {string} code Código del criterio (ver CRITERIA).
 * @property {string} condition Condición evaluada, legible.
 * @property {number} time Instante (s).
 * @property {string} section Tramo.
 * @property {number} position Coordenada s (m).
 * @property {number} x Posición horizontal (m).
 * @property {number} y Altura (m).
 * @property {number} value Valor calculado.
 * @property {number} limit Límite exigido.
 * @property {string} unit Unidad del valor y del límite.
 * @property {string} comparison Relación exigida ("<", "≤", ">", "≥").
 * @property {number} [car] Carro que lo produjo (desde 0), solo con varios carros.
 */

/**
 * Ubicación de un evento: la del carro que lo produjo con varios carros
 * (con su índice), o la del delantero.
 * @typedef {{section: string, position: number, x: number, y: number, car?: number}} EventPlace
 */

/**
 * Lugar del delantero (o de la partícula).
 * @param {any} state
 * @returns {EventPlace}
 */
function leadPlace(state) {
  return { section: state.section, position: state.distance, x: state.position.x, y: state.position.y };
}

/**
 * Lugar del carro que elige `score` (el de menor puntaje) entre los que
 * cumplen `eligible`. Con un carro, el del delantero.
 * @param {any} state
 * @param {(car: import("../integration/step.js").CarSample) => number} score
 * @param {(car: import("../integration/step.js").CarSample) => boolean} [eligible]
 * @returns {EventPlace}
 */
function placeOf(state, score, eligible = () => true) {
  const cars = state.cars;
  if (!cars || cars.length < 2) return leadPlace(state);

  let chosen = -1;
  for (let index = 0; index < cars.length; index++) {
    if (!eligible(cars[index])) continue;
    if (chosen < 0 || score(cars[index]) < score(cars[chosen])) chosen = index;
  }
  if (chosen < 0) return leadPlace(state);

  const car = cars[chosen];
  return { section: car.section, position: car.distance, x: car.x, y: car.y, car: chosen };
}

/**
 * @param {any} state
 * @param {string} code
 * @param {string} condition
 * @param {number} value
 * @param {number} limit
 * @param {string} unit
 * @param {string} comparison
 * @param {EventPlace} [place] Dónde ocurrió (por defecto, el delantero).
 * @returns {ViolationEvent}
 */
function createEvent(state, code, condition, value, limit, unit, comparison, place = leadPlace(state)) {
  return {
    code,
    condition,
    time: state.time,
    section: place.section,
    position: place.position,
    x: place.x,
    y: place.y,
    value,
    limit,
    unit,
    comparison,
    ...(place.car === undefined ? {} : { car: place.car })
  };
}

/**
 * Evalúa los criterios sobre un estado. Devuelve `null` si todos se
 * cumplen; en caso contrario, el nuevo estado de la simulación y el
 * evento que lo justifica.
 *
 * @param {any} state Estado calculado por el integrador.
 * @param {import("../config.js").SimulationConfig} config
 * @param {import("../track/builder.js").Track} track
 * @returns {{status: string, event: ViolationEvent} | null}
 */
export function evaluateState(state, config, track) {
  const inLoop = state.kind === "loop";
  const strict = config.contactModel === "strict";
  // Con varios carros manda el peor: la normal más chica (en toda la vía, o entre los carros que están en un loop).
  const articulated = state.minNormal !== undefined;
  const normal = strict ? (articulated ? /** @type {number} */ (state.minNormal) : state.forces.normal) : articulated ? state.minLoopNormal ?? null : inLoop ? state.forces.normal : null;

  if (normal !== null && normal <= 0) {
    return {
      status: "lost-contact",
      event: createEvent(
        state,
        strict ? CRITERIA.CONTACT : CRITERIA.LOOP_CONTACT,
        strict ? "Contacto con la vía: N > 0" : "Contacto en el loop: N > 0",
        normal,
        0,
        "N",
        ">",
        strict ? placeOf(state, car => car.normal) : placeOf(state, car => car.normal, car => track.segments[car.segmentIndex]?.kind === "loop")
      )
    };
  }

  // Dentro de un lanzador, la aceleración hacia adelante no puede pasar del límite de la regla.
  const launchLimit = config.maxLaunchAcceleration * config.gravity;
  if (state.zoneKind === "booster" && state.tangentialAcceleration > launchLimit + 1e-9) {
    return {
      status: "rejected",
      event: createEvent(
        state,
        CRITERIA.LAUNCH,
        `Aceleración del lanzador ≤ ${config.maxLaunchAcceleration} g`,
        state.tangentialAcceleration / config.gravity,
        config.maxLaunchAcceleration,
        "g",
        "≤"
      )
    };
  }

  // Los frenos de ajuste no pueden desacelerar más de 1 g, igual que los frenos de la recta final.
  const trimDeceleration = Math.abs(state.forces.trim ?? 0) / config.mass;
  if (state.zoneKind === "trim" && trimDeceleration > MAX_BRAKE_DECELERATION + 1e-9) {
    return {
      status: "rejected",
      event: createEvent(state, CRITERIA.TRIM, "Desaceleración de los frenos de ajuste ≤ 1 g", trimDeceleration / config.gravity, MAX_BRAKE_DECELERATION / config.gravity, "g", "≤")
    };
  }

  if (state.load > config.maxLoad) {
    return {
      status: "rejected",
      event: createEvent(
        state,
        CRITERIA.MAX_LOAD,
        "Fuerza g máxima sobre los pasajeros: n ≤ n_máx",
        state.load,
        config.maxLoad,
        "g",
        "≤",
        placeOf(state, car => -car.load)
      )
    };
  }

  const lowestLoad = state.minCarLoad ?? state.load;
  if (!strict && lowestLoad < config.minLoad) {
    return {
      status: "rejected",
      event: createEvent(
        state,
        CRITERIA.MIN_LOAD,
        "Fuerza g mínima sobre los pasajeros: n ≥ n_mín",
        lowestLoad,
        config.minLoad,
        "g",
        "≥",
        placeOf(state, car => car.load)
      )
    };
  }

  if (state.springCompression > config.maxCompression) {
    return {
      status: "rejected",
      event: createEvent(
        state,
        CRITERIA.COMPRESSION,
        "Compresión del resorte: x ≤ x_máx",
        state.springCompression,
        config.maxCompression,
        "m",
        "≤"
      )
    };
  }

  if (state.distance >= track.totalLength) {
    return {
      status: "rejected",
      event: createEvent(
        state,
        CRITERIA.OVERRUN,
        "Detenerse antes del final de la zona de frenado: s < s_F",
        state.distance,
        track.totalLength,
        "m",
        "<"
      )
    };
  }

  if (state.distance <= 0 && state.velocity < 0) {
    return {
      status: "stalled",
      event: createEvent(
        state,
        CRITERIA.REVERSE,
        "Retroceso hasta el inicio: el tren regresó a A y quedó retenido",
        state.velocity,
        0,
        "m/s",
        "≥"
      )
    };
  }

  const climbing = Math.sin(state.angle) > CLIMB_SINE_THRESHOLD;

  if (
    climbing &&
    state.distance > MIN_SPEED_WARMUP_DISTANCE &&
    state.distance < track.brakeStart &&
    state.velocity >= 0 &&
    state.velocity < config.minSpeed
  ) {
    return {
      status: "stalled",
      event: createEvent(
        state,
        CRITERIA.MIN_SPEED,
        "Rapidez mínima en subida: v > v_mín",
        state.velocity,
        config.minSpeed,
        "m/s",
        ">"
      )
    };
  }

  if (state.time >= config.maxTime) {
    return {
      status: "timeout",
      event: createEvent(
        state,
        CRITERIA.TIMEOUT,
        "Detenerse dentro del tiempo de observación: t < t_máx",
        state.time,
        config.maxTime,
        "s",
        "<"
      )
    };
  }

  return null;
}
