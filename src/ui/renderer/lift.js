/**
 * Subida por cadena para dibujar: la misma geometría que usa la física
 * (`physics/track/lift.js`), con su polilínea para rieles, cadena, soportes,
 * casa de máquinas, árboles y encuadre, y la posición de los carros que
 * todavía están detrás de A. A es su punto final; la cima, de 8 m de radio
 * como mínimo, puede sobresalir de A. Sin subida, es un andén a la altura de A.
 */
import { buildLift, liftGeometryAt, liftPolyline, liftHeightAt as heightOnLift } from "../../physics/track/lift.js";

/** Rapidez de la cadena predefinida (m/s); la de cada trazado está en `track.lift.chainSpeed`. */
export const CHAIN_SPEED_MPS = 2;

/**
 * @typedef {{x: number, y: number}} Point
 * @typedef {import("../../physics/track/lift.js").Lift} Lift
 * @typedef {{points: Point[], base: Point, foot: Point, crest: Point, chain: boolean, chainSpeed: number, geometry: Lift}} LiftPath
 *   `base`: inicio del tramo de embarque; `foot`: pie de la subida; `crest`: A; `chain`: si hay cadena (subida);
 *   `geometry`: la subida de la librería.
 */

/** @type {WeakMap<object, LiftPath>} */
const cache = new WeakMap();

/**
 * Subida única hasta A (se arma una vez por trazado).
 * @param {any} track Trazado construido.
 * @returns {LiftPath}
 */
export function liftPath(track) {
  const known = cache.get(track);
  if (known) return known;

  const geometry = buildLift(track);
  const path = {
    points: liftPolyline(geometry),
    base: geometry.base,
    foot: geometry.foot,
    crest: geometry.crest,
    chain: geometry.kind === "chain",
    chainSpeed: geometry.chainSpeed,
    geometry
  };
  cache.set(track, path);
  return path;
}

/**
 * Punto a `distanceBeforeA` metros de A hacia atrás, sobre la subida; más
 * allá de la base sigue por el suelo. `angle` es la dirección de marcha.
 * @param {LiftPath} path
 * @param {number} distanceBeforeA
 */
export function pointOnLift(path, distanceBeforeA) {
  return liftGeometryAt(path.geometry, distanceBeforeA);
}

/**
 * Altura de la subida en la abscisa `x` (0 fuera de ella).
 * @param {LiftPath} path
 * @param {number} x
 */
export function liftHeightAt(path, x) {
  return heightOnLift(path.geometry, x);
}

/**
 * Punto a `distance` metros de la base, a lo largo de la subida, con la
 * dirección de marcha (para cadena, trinquetes y eslabones).
 * @param {LiftPath} path
 * @param {number} distance
 */
export function pointFromBase(path, distance) {
  return pointOnLift(path, liftLength(path) - distance);
}

/**
 * Largo de la subida, de la base a A (m).
 * @param {LiftPath} path
 */
export function liftLength(path) {
  return path.geometry.length;
}
