import { runSimulation, buildTrack, resolveConfig, DEFAULT_LIFT } from "../src/physics/index.js";
import { CART_MASS, DEFAULT_PASSENGER_MASS, SEATS_PER_CART } from "../src/game/passengers.ts";
import { designKey } from "../src/lib/design-key.ts";

/** Masa de un carro lleno: el carro y sus 4 pasajeros de 75 kg. */
export const FULL_CAR_MASS = CART_MASS + SEATS_PER_CART * DEFAULT_PASSENGER_MASS;

/**
 * Personalizado con A a 20 m y una caída recta de 33,7° (hasta x = 30 m), con
 * carros llenos: hasta 3 cruzan la cima de la subida; con más, el último
 * pierde contacto en ella (modelo estricto).
 * @param {number} trainCars
 */
export function steepDropConfig(trainCars) {
  return resolveConfig({
    initialHeight: 20,
    trackWidth: 180,
    trainCars,
    mass: trainCars * FULL_CAR_MASS,
    track: [{ type: "start", lift: { ...DEFAULT_LIFT } }, { type: "point", x: 30, y: 0 }, { type: "end", x: 180 }]
  });
}

/** Configuración base sin pérdidas usada por las pruebas analíticas. */
export const IDEAL = Object.freeze({
  mass: 500,
  gravity: 9.81,
  friction: 0,
  initialSpeed: 0,
  brakeMode: "station",
  brakeDeceleration: 5,
  brakingLength: 100,
  maxLoad: 10,
  contactModel: "strict",
  maxTime: 120
});

/**
 * Ejecuta la simulación y devuelve el run junto con el trazado.
 * @param {Record<string, unknown>} overrides
 * @param {Record<string, unknown>} [options]
 */
export function simulate(overrides, options = {}) {
  const config = { ...IDEAL, ...overrides };
  return { ...runSimulation(config, options), track: buildTrack(config) };
}

/**
 * Primer par de estados consecutivos que encierra la coordenada s.
 * @param {any[]} history
 * @param {number} distance
 */
export function bracketAtDistance(history, distance) {
  for (let index = 1; index < history.length; index++) {
    if (history[index - 1].distance <= distance && history[index].distance >= distance) {
      return [history[index - 1], history[index]];
    }
  }

  throw new Error(`El historial nunca alcanza s = ${distance}`);
}

/**
 * Tiempo interpolado linealmente en el que el tren pasa por s.
 * @param {any[]} history
 * @param {number} distance
 */
export function timeAtDistance(history, distance) {
  const [before, after] = bracketAtDistance(history, distance);
  const fraction = (distance - before.distance) / (after.distance - before.distance);
  return before.time + fraction * (after.time - before.time);
}

/**
 * Congela recursivamente un objeto (para comprobar que no se muta).
 * @template T
 * @param {T} value
 * @returns {T}
 */
export function deepFreeze(value) {
  if (value && typeof value === "object" && !Object.isFrozen(value)) {
    Object.freeze(value);
    Object.values(value).forEach(deepFreeze);
  }

  return value;
}

/**
 * Resultado de auditoría como el que arma `LiveAudit`: la configuración
 * resuelta, el dictamen, el estado final, el historial muestreado y el
 * informe en lenguaje claro.
 * @param {Record<string, unknown>} input
 */
export async function auditResultFor(input) {
  const { resolveConfig } = await import("../src/physics/index.js");
  const { sampleHistory } = await import("../src/lib/sampling.ts");
  const { buildAudit } = await import("../src/lib/audit.ts");
  const config = resolveConfig(input);
  const run = runSimulation(config);
  return {
    key: designKey(config),
    config,
    verdict: run.verdict,
    final: run.final,
    history: sampleHistory(run.history),
    report: buildAudit(run.verdict, config)
  };
}
