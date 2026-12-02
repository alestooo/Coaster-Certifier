/**
 * Radio mínimo de las curvas para los carros de 2,8 m. En una curva cóncava
 * (valles y loops, con la carrocería del lado de adentro) se acercan los
 * techos de dos carros; en una convexa (crestas) el riel se levanta entre
 * los ejes hacia el chasis. Cada una tiene su mínimo (constants.js).
 *
 * Es una condición del diseño que arma la interfaz (auditoría e informe):
 * el dictamen de la librería y el script headless no la incluyen.
 */
import { buildTrack } from "../track/builder.js";
import { geometryAt } from "../track/geometry.js";
import { buildLift, liftGeometryAt } from "../track/lift.js";
import { MIN_CONCAVE_CAR_RADIUS_M, MIN_CONVEX_CAR_RADIUS_M } from "../constants.js";

/** Paso con que se recorre la vía buscando la curva más cerrada (m). */
const SAMPLE_STEP_M = 0.05;

/**
 * @typedef {Object} Curve
 * @property {number} radius Radio de la curva (m; Infinity si no hay curvas).
 * @property {number} limit Radio mínimo para su tipo de curva (m).
 * @property {boolean} concave Cóncava (valle, loop) o convexa (cresta).
 * @property {number} distance Coordenada s (m; negativa sobre la subida).
 * @property {string} section Tramo.
 */

/**
 * Curva de curvatura `curvature` (con signo: positiva si gira hacia la carrocería).
 * @param {number} curvature @param {number} distance @param {string} section
 * @returns {Curve}
 */
function curveOf(curvature, distance, section) {
  const concave = curvature > 0;
  return {
    radius: 1 / Math.abs(curvature),
    limit: concave ? MIN_CONCAVE_CAR_RADIUS_M : MIN_CONVEX_CAR_RADIUS_M,
    concave,
    distance,
    section
  };
}

/**
 * La más exigente de dos curvas: la de menor radio respecto de su mínimo.
 * @param {Curve} current @param {Curve} candidate
 */
function tighter(current, candidate) {
  return candidate.radius / candidate.limit < current.radius / current.limit ? candidate : current;
}

/**
 * Curva más exigente para los carros: la de menor radio respecto del mínimo
 * de su tipo, en la vía (muestreada cada SAMPLE_STEP_M) y en los empalmes
 * de la subida.
 * @param {any} track Trazado construido.
 * @returns {Curve}
 */
export function tightestCurve(track) {
  const lift = buildLift(track);
  /** @type {Curve} */
  let tightest = { radius: Infinity, limit: MIN_CONCAVE_CAR_RADIUS_M, concave: true, distance: 0, section: geometryAt(track, 0).section };

  for (const piece of lift.pieces) {
    if (piece.curvature === 0) continue;
    const behind = lift.length - (piece.from + piece.length / 2);
    tightest = tighter(tightest, curveOf(piece.curvature, -behind, liftGeometryAt(lift, behind).section));
  }

  const samples = Math.floor(track.totalLength / SAMPLE_STEP_M);
  for (let index = 0; index <= samples; index++) {
    const distance = index * SAMPLE_STEP_M;
    const { curvature, section } = geometryAt(track, distance);
    if (curvature !== 0) tightest = tighter(tightest, curveOf(curvature, distance, section));
  }

  return tightest;
}

/**
 * Condición «Radio mínimo para carros de 2,8 m» del diseño.
 * @param {any} config Configuración resuelta.
 * @returns {import("./verdict.js").DesignCheck}
 */
export function carFitCheck(config) {
  const curve = tightestCurve(buildTrack(config));
  const kind = curve.concave ? "cóncava" : "convexa";
  const detail = Number.isFinite(curve.radius)
    ? `R = ${curve.radius.toFixed(2)} m en ${curve.section} (curva ${kind}) frente a R_mín = ${curve.limit.toFixed(2)} m`
    : "La vía no tiene curvas.";

  return {
    id: "car-radius",
    name: "Radio mínimo para carros de 2,8 m",
    ok: curve.radius >= curve.limit,
    severity: "warning",
    formula: "R ≥ R_mín",
    detail,
    actual: curve.radius,
    limit: curve.limit,
    where: curve.section,
    curve: curve.concave ? "concave" : "convex"
  };
}
