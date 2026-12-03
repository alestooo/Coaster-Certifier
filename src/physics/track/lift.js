/**
 * Subida por cadena: una sola geometría del suelo hasta A, que usan la
 * física (los carros que todavía no pasaron A) y el dibujo (rieles, cadena,
 * soportes y encuadre).
 *
 * De la base hacia A, cuatro piezas tangentes entre sí:
 * 1. tramo de embarque horizontal sobre el suelo;
 * 2. empalme cóncavo del pie, del suelo al ángulo de la cadena;
 * 3. rampa recta con el ángulo de la cadena;
 * 4. empalme de la cima, que termina en A con la tangente de la vía.
 *
 * El radio de la cima es el mayor que no deja sobresalir la subida más de
 * LIFT_MAX_CREST_RISE_M sobre A, pero nunca menos de LIFT_MIN_CREST_RADIUS_M:
 * con caídas empinadas, la cima sobresale de A lo que pide ese radio. Si los
 * empalmes no entran bajo A, los dos se achican en la misma proporción. Sin subida (montaña rusa lanzada), es
 * un andén horizontal a la altura de A.
 */
import { geometryAt } from "./geometry.js";
import {
  LIFT_LEAD_IN_M,
  LIFT_FOOT_RADIUS_M,
  LIFT_MAX_CREST_RISE_M,
  LIFT_MIN_CREST_RADIUS_M,
  LIFT_MAX_CREST_RADIUS_M
} from "../constants.js";

/** Iteraciones de bisección para hallar la abscisa sobre la subida. */
const HEIGHT_ITERATIONS = 60;

/** Flecha máxima entre la polilínea dibujada y los arcos de la subida (m). */
const POLYLINE_SAG_M = 0.0005;

/**
 * @typedef {{x: number, y: number}} Point
 * @typedef {{start: Point, from: number, angle: number, curvature: number, length: number}} LiftPiece
 *   Pieza recorrida desde la base: `from` es su inicio, en metros desde la base.
 * @typedef {Object} Lift
 * @property {"chain"|"platform"} kind
 * @property {Point} crest A.
 * @property {Point} foot Fin del embarque, donde empieza el empalme del pie.
 * @property {Point} base Inicio del embarque.
 * @property {number} rampAngle Ángulo de la cadena α (rad).
 * @property {number} dropAngle Ángulo de la vía en A θ_A (rad).
 * @property {number} crestRadius Radio del empalme de la cima (m; 0 si no hay).
 * @property {number} footRadius Radio del empalme del pie (m; 0 si no hay).
 * @property {number} length Largo de la base a A (m).
 * @property {number} chainSpeed Rapidez de la cadena (m/s; 0 sin subida).
 * @property {readonly LiftPiece[]} pieces
 * @typedef {{x: number, y: number, angle: number, curvature: number, kind: string, section: string, segmentIndex: number}} LiftGeometry
 */

/** @type {WeakMap<object, Lift>} */
const cache = new WeakMap();

/**
 * Radio de partida del empalme de la cima, antes de ajustarlo a la altura de A.
 * @param {number} dropAngle @param {number} rampAngle
 */
function nominalCrestRadius(dropAngle, rampAngle) {
  if (Math.abs(dropAngle - rampAngle) < 1e-12) return 0;
  // Vía que sigue subiendo más empinada que la cadena: empalme cóncavo, como el del pie.
  if (dropAngle > rampAngle) return LIFT_FOOT_RADIUS_M;
  const rise = 1 - Math.cos(dropAngle);
  // Si la vía sigue subiendo después de A, la cima no sobresale: solo manda el radio máximo.
  if (dropAngle >= 0 || rise < 1e-12) return LIFT_MAX_CREST_RADIUS_M;
  return Math.min(Math.max(LIFT_MAX_CREST_RISE_M / rise, LIFT_MIN_CREST_RADIUS_M), LIFT_MAX_CREST_RADIUS_M);
}

/**
 * Curvatura con signo de un arco que gira de `from` a `to` con radio `radius`.
 * @param {number} from @param {number} to @param {number} radius
 */
function arcCurvature(from, to, radius) {
  return radius > 0 && to !== from ? Math.sign(to - from) / radius : 0;
}

/**
 * Desplazamiento de un arco (o recta) de largo `length` que parte con ángulo `angle`.
 * @param {number} angle @param {number} curvature @param {number} length
 */
function displacement(angle, curvature, length) {
  if (curvature === 0) return { x: length * Math.cos(angle), y: length * Math.sin(angle) };
  const end = angle + curvature * length;
  return { x: (Math.sin(end) - Math.sin(angle)) / curvature, y: -(Math.cos(end) - Math.cos(angle)) / curvature };
}

/**
 * Piezas con su inicio acumulado desde la base (las de largo 0 se omiten).
 * @param {Omit<LiftPiece, "from">[]} pieces
 * @returns {readonly LiftPiece[]}
 */
function chained(pieces) {
  let from = 0;
  return Object.freeze(
    pieces
      .filter(piece => piece.length > 0)
      .map(piece => {
        const placed = Object.freeze({ ...piece, from });
        from += piece.length;
        return placed;
      })
  );
}

/**
 * Andén horizontal a la altura de A, para una montaña rusa sin subida.
 * @param {Point} crest @param {number} dropAngle
 * @returns {Lift}
 */
function platform(crest, dropAngle) {
  const base = { x: crest.x - LIFT_LEAD_IN_M, y: crest.y };
  return Object.freeze({
    kind: "platform",
    crest,
    foot: base,
    base,
    rampAngle: 0,
    dropAngle,
    crestRadius: 0,
    footRadius: 0,
    length: LIFT_LEAD_IN_M,
    chainSpeed: 0,
    pieces: chained([{ start: base, angle: 0, curvature: 0, length: LIFT_LEAD_IN_M }])
  });
}

/**
 * Subida que termina en `crest` con la tangente `dropAngle`.
 * @param {{crest: Point, dropAngle: number, lift: {angle: number, chainSpeed: number} | null}} input
 * @returns {Lift}
 */
export function createLift({ crest, dropAngle, lift }) {
  const top = { x: crest.x, y: crest.y };
  if (!lift) return platform(top, dropAngle);

  const rampAngle = lift.angle;
  const crestSign = Math.sign(dropAngle - rampAngle);
  // Lo que baja el empalme de la cima, de A hacia atrás, por metro de radio (negativo si arranca sobre A).
  const crestDropPerRadius = -crestSign * (Math.cos(dropAngle) - Math.cos(rampAngle));
  const footRisePerRadius = 1 - Math.cos(rampAngle);

  let crestRadius = nominalCrestRadius(dropAngle, rampAngle);
  let footRadius = LIFT_FOOT_RADIUS_M;
  const needed = crestRadius * Math.max(0, crestDropPerRadius) + footRadius * footRisePerRadius;
  if (needed > top.y) {
    const scale = Math.max(0, top.y) / needed;
    crestRadius *= scale;
    footRadius *= scale;
  }

  const crestCurvature = arcCurvature(rampAngle, dropAngle, crestRadius);
  const crestLength = crestRadius * Math.abs(dropAngle - rampAngle);
  const crestShift = displacement(rampAngle, crestCurvature, crestLength);
  const crestStart = { x: top.x - crestShift.x, y: top.y - crestShift.y };

  const footRise = footRadius * footRisePerRadius;
  const rampLength = Math.max(0, (crestStart.y - footRise) / Math.sin(rampAngle));
  const rampStart = { x: crestStart.x - rampLength * Math.cos(rampAngle), y: crestStart.y - rampLength * Math.sin(rampAngle) };
  const footLength = footRadius * rampAngle;
  const foot = { x: rampStart.x - footRadius * Math.sin(rampAngle), y: 0 };
  const base = { x: foot.x - LIFT_LEAD_IN_M, y: 0 };

  const pieces = chained([
    { start: base, angle: 0, curvature: 0, length: LIFT_LEAD_IN_M },
    { start: foot, angle: 0, curvature: arcCurvature(0, rampAngle, footRadius), length: footLength },
    { start: rampStart, angle: rampAngle, curvature: 0, length: rampLength },
    { start: crestStart, angle: rampAngle, curvature: crestCurvature, length: crestLength }
  ]);
  const last = pieces.at(-1);

  return Object.freeze({
    kind: "chain",
    crest: top,
    foot,
    base,
    rampAngle,
    dropAngle,
    crestRadius,
    footRadius,
    length: last ? last.from + last.length : 0,
    chainSpeed: lift.chainSpeed,
    pieces
  });
}

/**
 * Subida del trazado (se calcula una vez por objeto `track`).
 * @param {any} track
 * @returns {Lift}
 */
export function buildLift(track) {
  const known = cache.get(track);
  if (known) return known;

  const a = geometryAt(track, 0);
  const lift = createLift({ crest: { x: a.x, y: a.y }, dropAngle: a.angle, lift: track.lift ?? null });
  cache.set(track, lift);
  return lift;
}

/**
 * Geometría a `behind` metros antes de A sobre la subida. Pasada la base,
 * sigue horizontal (sobre el suelo, o el andén sin subida).
 * @param {Lift} lift
 * @param {number} behind
 * @returns {LiftGeometry}
 */
export function liftGeometryAt(lift, behind) {
  const meta = lift.kind === "chain"
    ? { kind: "lift", section: "Subida", segmentIndex: -1 }
    : { kind: "platform", section: "Estación", segmentIndex: -1 };
  const along = lift.length - Math.max(0, behind);

  if (along <= 0 || lift.pieces.length === 0) {
    return { x: lift.base.x + Math.min(0, along), y: lift.base.y, angle: 0, curvature: 0, ...meta };
  }

  const piece = lift.pieces.findLast(candidate => candidate.from <= along) ?? lift.pieces[0];
  const local = Math.min(piece.length, along - piece.from);
  const shift = displacement(piece.angle, piece.curvature, local);

  return {
    x: piece.start.x + shift.x,
    y: piece.start.y + shift.y,
    angle: piece.angle + piece.curvature * local,
    curvature: piece.curvature,
    ...meta
  };
}

/**
 * Geometría del riel completo: la subida antes de A, la vía de A a F y,
 * pasado F, la prolongación recta por la tangente final (para dibujar
 * carros que pasan el final de la zona de frenado).
 * @param {any} track
 * @param {number} distance Coordenada s (m).
 * @param {Lift} [lift] La subida del trazado, si ya se tiene.
 */
export function railGeometryAt(track, distance, lift = buildLift(track)) {
  if (distance < 0) return liftGeometryAt(lift, -distance);
  if (distance <= track.totalLength) return geometryAt(track, distance);

  const end = geometryAt(track, track.totalLength);
  const extra = distance - track.totalLength;
  return { ...end, x: end.x + extra * Math.cos(end.angle), y: end.y + extra * Math.sin(end.angle), curvature: 0 };
}

/**
 * Puntos de la subida, de la base a A (A incluida): cada `step` metros como
 * mucho, y más juntos en los empalmes para que la polilínea no se aparte de
 * los arcos más de POLYLINE_SAG_M.
 * @param {Lift} lift
 * @param {number} [step]
 * @returns {Point[]}
 */
export function liftPolyline(lift, step = 0.25) {
  /** @type {Point[]} */
  const points = [];
  for (const piece of lift.pieces) {
    const spacing = piece.curvature === 0 ? step : Math.min(step, Math.sqrt((8 * POLYLINE_SAG_M) / Math.abs(piece.curvature)));
    const count = Math.max(1, Math.ceil(piece.length / spacing));
    for (let index = 0; index < count; index++) {
      const shift = displacement(piece.angle, piece.curvature, (piece.length * index) / count);
      points.push({ x: piece.start.x + shift.x, y: piece.start.y + shift.y });
    }
  }
  const end = liftGeometryAt(lift, 0);
  points.push({ x: end.x, y: end.y });
  return points;
}

/**
 * Altura de la subida en la abscisa `x` (0 fuera de ella). La subida avanza
 * siempre hacia +x, así que se busca por bisección sobre su largo.
 * @param {Lift} lift
 * @param {number} x
 */
export function liftHeightAt(lift, x) {
  if (x < lift.base.x || x > lift.crest.x) return 0;

  let low = 0;
  let high = lift.length;
  for (let iteration = 0; iteration < HEIGHT_ITERATIONS; iteration++) {
    const middle = (low + high) / 2;
    if (liftGeometryAt(lift, lift.length - middle).x < x) low = middle;
    else high = middle;
  }

  return liftGeometryAt(lift, lift.length - (low + high) / 2).y;
}
