/**
 * Fuerzas sobre el carro delantero, en pesos (m·g): qué flechas dibuja la
 * capa «Flechas de fuerzas» y con qué color. La leyenda de «Vista» usa la
 * misma lista, así que los colores coinciden siempre.
 *
 * P vale un peso; N es la fuerza g del carro delantero (con el tren
 * articulado, la suya, no la del más cargado). Las tangenciales también son
 * las suyas: con varios carros, la física informa la parte de cada uno (el
 * lanzador solo empuja a los que están adentro, el resorte al delantero…).
 * Falta el enganche con el carro de atrás, que no es una de las siete.
 */
import { PALETTE } from "./palette.js";
import { clamp } from "./draw.js";

/** Largo máximo de una flecha, en pesos: un resorte muy duro no cruza la pantalla. */
export const MAX_ARROW_WEIGHTS = 6;
/** Por debajo de esto (en pesos) la flecha no se distingue y no se dibuja; el peso va siempre. */
const MIN_ARROW_WEIGHTS = 0.02;

/** @typedef {{ id: string, symbol: string, name: string, color: string }} ForceKind */
/** @typedef {"down" | "normal" | "tangent"} ForceAxis */
/** @typedef {{ id: string, symbol: string, color: string, weights: number, axis: ForceAxis }} ForceArrow */

/** @type {readonly ForceKind[]} */
export const FORCE_KINDS = Object.freeze(
  [
    { id: "weight", symbol: "P", name: "Peso", color: PALETTE.weight },
    { id: "normal", symbol: "N", name: "Normal", color: PALETTE.normal },
    { id: "friction", symbol: "f", name: "Rodadura", color: PALETTE.friction },
    { id: "air", symbol: "F_aire", name: "Arrastre del aire", color: PALETTE.air },
    { id: "booster", symbol: "F_lanzador", name: "Lanzador", color: PALETTE.booster },
    { id: "brake", symbol: "F_freno", name: "Frenos (estación y de ajuste)", color: PALETTE.brakeForce },
    { id: "spring", symbol: "F_resorte", name: "Resorte y amortiguador", color: PALETTE.springForce }
  ].map(kind => Object.freeze(kind))
);

/** @type {Readonly<Record<string, ForceAxis>>} */
const AXIS = Object.freeze({ weight: "down", normal: "normal" });

/**
 * Flechas de un instante, en el orden de `FORCE_KINDS`.
 * @param {{ load: number, cars?: { load: number, forces?: Record<string, number> }[], forces: Record<string, number | undefined> }} state
 * @param {{ mass: number, gravity: number }} config
 * @returns {ForceArrow[]}
 */
export function forceArrows(state, config) {
  // Con varios carros, las del delantero en su propio peso; con uno, las del tren en el suyo (son las mismas).
  const cars = state.cars ?? [];
  const own = cars[0]?.forces;
  const forces = own ?? state.forces;
  const weight = (own ? config.mass / cars.length : config.mass) * config.gravity;
  const force = (/** @type {string} */ key) => forces[key] ?? 0;
  /** @type {Record<string, number>} */
  const weights = {
    weight: 1,
    normal: state.cars?.[0]?.load ?? state.load,
    friction: force("friction") / weight,
    air: force("air") / weight,
    booster: force("booster") / weight,
    brake: (force("brake") + force("trim")) / weight,
    spring: (force("spring") + force("damper")) / weight
  };

  return FORCE_KINDS.map(kind => ({
    id: kind.id,
    symbol: kind.symbol,
    color: kind.color,
    weights: clamp(weights[kind.id], -MAX_ARROW_WEIGHTS, MAX_ARROW_WEIGHTS),
    axis: AXIS[kind.id] ?? "tangent"
  })).filter(arrow => arrow.id === "weight" || Math.abs(arrow.weights) >= MIN_ARROW_WEIGHTS);
}
