/**
 * Dónde va el pin de un incumplimiento. Un recorrido rechazado se corta en el
 * incumplimiento: al terminar, el tren queda justo debajo del pin. Entonces el
 * pin sube lo que mide el tren (con un trazo hasta el punto exacto) para no
 * taparlo ni tapar la cruz del lienzo.
 */
import { geometryAt } from "../physics/index.js";
import type { SimulationConfig, Track } from "./types";

export interface ScreenPoint {
  x: number;
  y: number;
}

/** Cada cuántos metros se toma un punto del tren para ver si queda bajo el pin. */
const TRAIN_SAMPLE_M = 2;
/** Alto del tren con su gente (m) y lo mínimo que sube el pin (px), para que no lo tape a ningún zoom. */
const TRAIN_HEIGHT_M = 2.6;
const MIN_PIN_LIFT_PX = 30;

/** Cuánto tiene que subir el pin a esta escala (px por metro) para dejar ver el tren. */
export function pinClearance(scale: number): number {
  return Math.max(MIN_PIN_LIFT_PX, scale * TRAIN_HEIGHT_M);
}

/** Cuánto sube el pin (px): `clearance` si algún punto del tren está a menos de eso, si no 0. */
export function pinLift(pin: ScreenPoint, train: readonly ScreenPoint[], clearance: number): number {
  return train.some(point => Math.hypot(point.x - pin.x, point.y - pin.y) < clearance) ? clearance : 0;
}

/** Puntos del tren sobre la vía, de la cabeza (en `distance`) a la cola, en pantalla. */
export function trainScreenPoints(track: Track, distance: number, config: Pick<SimulationConfig, "trainCars" | "carSpacing">, toScreen: (point: ScreenPoint) => ScreenPoint): ScreenPoint[] {
  const length = Math.max(0, (config.trainCars - 1) * config.carSpacing);
  const steps = Math.max(1, Math.ceil(length / TRAIN_SAMPLE_M));

  return Array.from({ length: steps + 1 }, (_, index) => {
    const at = geometryAt(track, Math.max(0, distance - (length * index) / steps));
    return toScreen({ x: at.x, y: at.y });
  });
}
