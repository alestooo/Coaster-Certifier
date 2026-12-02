/**
 * Estado del recorrido auditado en cualquier instante: la reproducción
 * avanza con el reloj, no muestra por muestra. Entre dos muestras del
 * historial, los valores continuos se interpolan linealmente y la posición
 * se lee de la geometría del riel en la distancia interpolada, así el tren
 * nunca se sale de la vía. Lo discreto (estado, eventos, zona) es lo de la
 * muestra anterior: un incumplimiento aparece cuando el reloj llega a él.
 */
import { railGeometryAt, timeIndex } from "../physics/index.js";
import type { SimulationState } from "./types";

export { timeIndex };

type Track = Parameters<typeof railGeometryAt>[0];
type Car = NonNullable<SimulationState["cars"]>[number];

/** Campos escalares del estado que se interpolan linealmente. */
const LINEAR_FIELDS = [
  "time",
  "distance",
  "velocity",
  "speed",
  "load",
  "minCarLoad",
  "minNormal",
  "minLoopNormal",
  "tangentialAcceleration",
  "normalAcceleration",
  "springCompression"
] as const;

const lerp = (from: number, to: number, fraction: number) => from + (to - from) * fraction;

/**
 * Copia de `from` con sus campos numéricos (todos, o los de `keys`)
 * interpolados hacia `to`; los que no son números en las dos muestras, como
 * un `null`, quedan como en `from`. Con lazos simples: se llama en cada cuadro.
 */
function blend<T extends object>(from: T, to: T, fraction: number, keys: readonly string[] = Object.keys(from)): T {
  const source = from as Record<string, unknown>;
  const target = to as Record<string, unknown>;
  const result: Record<string, unknown> = { ...source };
  for (const key of keys) {
    const a = source[key];
    const b = target[key];
    if (typeof a === "number" && typeof b === "number") result[key] = lerp(a, b, fraction);
  }
  return result as T;
}

/** Carro interpolado, ubicado sobre el riel en su distancia. */
function carBetween(track: Track, from: Car, to: Car | undefined, fraction: number): Car {
  const next = to ?? from;
  const distance = lerp(from.distance, next.distance, fraction);
  const geometry = railGeometryAt(track, distance);
  return {
    distance,
    load: lerp(from.load, next.load, fraction),
    normal: lerp(from.normal, next.normal, fraction),
    x: geometry.x,
    y: geometry.y,
    section: geometry.section,
    segmentIndex: geometry.segmentIndex
  };
}

/**
 * Estado del recorrido en el instante `time` (s). En el instante de una
 * muestra, o fuera del historial, devuelve la muestra misma (la primera o
 * la última).
 */
export function stateAt(history: readonly SimulationState[], track: Track, time: number): SimulationState {
  const index = timeIndex(history, time);
  const before = history[index];
  const after = history[index + 1];
  if (!after || time <= before.time) return before;

  const fraction = (time - before.time) / (after.time - before.time);
  const state = blend(before, after, fraction, LINEAR_FIELDS) as SimulationState & Record<string, unknown>;
  const geometry = railGeometryAt(track, state.distance);

  state.position = { x: geometry.x, y: geometry.y };
  state.angle = geometry.angle;
  state.curvature = geometry.curvature;
  state.section = geometry.section;
  state.segmentIndex = geometry.segmentIndex;
  state.kind = geometry.kind;
  state.forces = blend(before.forces, after.forces, fraction);
  state.energies = blend(before.energies, after.energies, fraction);
  if (before.cars) state.cars = before.cars.map((car, position) => carBetween(track, car, after.cars?.[position], fraction));
  // Se completa una copia recién creada; las muestras del historial no se tocan.
  return state;
}
