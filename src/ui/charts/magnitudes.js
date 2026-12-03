/**
 * Magnitudes del estado que se pueden graficar una contra otra (la gráfica
 * personalizada). Solo leen valores ya calculados: no hay física acá.
 */

/**
 * @typedef {import("../../physics/integration/step.js").SimulationState} SimulationState
 */

/**
 * @typedef {Object} Magnitude
 * @property {string} id
 * @property {string} symbol Símbolo en texto plano («a_t»), como en las leyendas.
 * @property {string} label Nombre para las listas y los títulos.
 * @property {string} unit
 * @property {(state: SimulationState) => number} read
 */

/** Las energías se grafican en kJ (el CSV las conserva en J). */
const J_PER_KJ = 1000;

/**
 * @param {"kinetic"|"gravitational"|"mechanical"|"dissipated"} key
 * @returns {(state: SimulationState) => number}
 */
const energyKj = key => state => state.energies[key] / J_PER_KJ;

/** @type {Magnitude[]} */
const LIST = [
  { id: "time", symbol: "t", label: "Tiempo", unit: "s", read: state => state.time },
  { id: "distance", symbol: "s", label: "Posición sobre la vía", unit: "m", read: state => state.distance },
  { id: "positionX", symbol: "x", label: "Posición horizontal", unit: "m", read: state => state.position.x },
  { id: "height", symbol: "y", label: "Altura", unit: "m", read: state => state.position.y },
  { id: "speed", symbol: "v", label: "Rapidez", unit: "m/s", read: state => state.speed },
  { id: "tangentialAcceleration", symbol: "a_t", label: "Aceleración tangencial", unit: "m/s²", read: state => state.tangentialAcceleration },
  { id: "normalAcceleration", symbol: "a_n", label: "Aceleración normal", unit: "m/s²", read: state => state.normalAcceleration },
  { id: "load", symbol: "n", label: "Fuerza g del peor carro", unit: "g", read: state => state.load },
  { id: "normal", symbol: "N", label: "Fuerza normal", unit: "N", read: state => state.forces.normal },
  { id: "kinetic", symbol: "E_c", label: "Energía cinética", unit: "kJ", read: energyKj("kinetic") },
  { id: "gravitational", symbol: "E_p", label: "Energía potencial", unit: "kJ", read: energyKj("gravitational") },
  { id: "mechanical", symbol: "E_m", label: "Energía mecánica", unit: "kJ", read: energyKj("mechanical") },
  { id: "dissipated", symbol: "E_dis", label: "Energía disipada", unit: "kJ", read: energyKj("dissipated") }
];

/** @type {ReadonlyArray<Readonly<Magnitude>>} */
export const MAGNITUDES = Object.freeze(LIST.map(item => Object.freeze(item)));

/** Ejes del recorrido: sobre ellos se ubican las marcas A–F, los tramos y el cabezal en columna. */
const TRACK_AXES = Object.freeze(["time", "distance"]);

/** Títulos de eje de hoy (las figuras del informe los usan tal cual). */
const TRACK_AXIS_TITLES = Object.freeze({ time: "Tiempo (s)", distance: "Posición s (m)" });

/**
 * La magnitud con ese id; uno desconocido es el tiempo.
 * @param {string} id
 * @returns {Magnitude}
 */
export function magnitude(id) {
  return MAGNITUDES.find(item => item.id === id) ?? MAGNITUDES[0];
}

/**
 * El tiempo y la posición sobre la vía avanzan con el recorrido; el resto puede ir y volver.
 * @param {string} id
 */
export function isTrackAxis(id) {
  return TRACK_AXES.includes(id);
}

/**
 * Título de un eje: nombre, símbolo y unidad («Altura y (m)»). Un símbolo con
 * subíndice («a_t») no va: el lienzo no tiene subíndices y el nombre ya lo dice.
 * @param {string} id
 */
export function axisTitle(id) {
  const item = magnitude(id);
  const symbol = item.symbol.includes("_") ? "" : ` ${item.symbol}`;
  return TRACK_AXIS_TITLES[/** @type {"time"|"distance"} */ (item.id)] ?? `${item.label}${symbol} (${item.unit})`;
}
