/**
 * Qué grafica cada tarjeta del panel: una gráfica fija con su eje
 * horizontal (tiempo o posición), o la personalizada con sus dos
 * magnitudes. Sin Chart.js: lo importa el taller.
 */
import { CHART_KINDS, chartDefinition, customChartTitle, customDefinition } from "./definitions.js";
import { magnitude, isTrackAxis } from "./magnitudes.js";

/**
 * @typedef {import("../../physics/integration/step.js").SimulationState} SimulationState
 * @typedef {import("./definitions.js").ChartDefinition} ChartDefinition
 * @typedef {import("./magnitudes.js").Magnitude} Magnitude
 * @typedef {"time" | "distance"} TrackAxis
 * @typedef {{ y: string, x: string }} CustomAxes
 * @typedef {{ kind: string, xAxis: TrackAxis }} FixedChartSpec
 * @typedef {{ kind: "custom", custom: CustomAxes }} CustomChartSpec
 * @typedef {FixedChartSpec | CustomChartSpec} ChartSpec
 * @typedef {{ xAxis: TrackAxis, custom: CustomAxes }} ChartView
 * @typedef {{ column: number } | { point: { x: number, y: number } }} ChartHead
 */

export const CUSTOM_KIND = "custom";

/** Al abrir: las gráficas en función del tiempo y la personalizada con la altura (lo que ninguna otra muestra). */
export const DEFAULT_CHART_VIEW = Object.freeze({
  xAxis: /** @type {TrackAxis} */ ("time"),
  custom: Object.freeze({ y: "height", x: "time" })
});

/**
 * @param {ChartSpec} spec
 * @returns {spec is CustomChartSpec}
 */
function isCustom(spec) {
  return spec.kind === CUSTOM_KIND;
}

/**
 * Las siete fijas con cada eje, armadas una vez: cambiar la personalizada no
 * le da a las fijas especificaciones nuevas (ni las vuelve a dibujar).
 * @type {Readonly<Record<TrackAxis, readonly FixedChartSpec[]>>}
 */
const FIXED_SPECS = Object.freeze({
  time: Object.freeze(CHART_KINDS.map(item => Object.freeze({ kind: item.id, xAxis: /** @type {TrackAxis} */ ("time") }))),
  distance: Object.freeze(CHART_KINDS.map(item => Object.freeze({ kind: item.id, xAxis: /** @type {TrackAxis} */ ("distance") })))
});

/**
 * Las ocho tarjetas del panel: las siete fijas con el eje elegido y la personalizada al final.
 * @param {ChartView} view
 * @returns {ChartSpec[]}
 */
export function chartSpecs(view) {
  return [...FIXED_SPECS[view.xAxis], { kind: CUSTOM_KIND, custom: { y: view.custom.y, x: view.custom.x } }];
}

/**
 * Nombre de la gráfica («Fuerza g», «Altura vs. tiempo»).
 * @param {ChartSpec} spec
 */
export function specTitle(spec) {
  if (isCustom(spec)) return customChartTitle(spec.custom.y, spec.custom.x);
  return CHART_KINDS.find(item => item.id === spec.kind)?.label ?? chartDefinition(spec.kind).label;
}

/**
 * Parte del nombre del archivo que identifica la gráfica.
 * @param {ChartSpec} spec
 */
export function specFileId(spec) {
  if (!isCustom(spec)) return spec.kind;
  return `personalizada-${spec.custom.y.toLowerCase()}-vs-${spec.custom.x.toLowerCase()}`;
}

/**
 * Definición, magnitud del eje horizontal y, si avanza con el recorrido, ese eje.
 * @param {{ kind: string, xAxis?: TrackAxis, custom?: CustomAxes }} options
 * @returns {{ definition: ChartDefinition, x: Magnitude, trackAxis: TrackAxis | null }}
 */
export function plotAxes(options) {
  if (options.kind === CUSTOM_KIND && options.custom) {
    const { y, x } = options.custom;
    const axis = magnitude(x);
    return { definition: customDefinition(y, x), x: axis, trackAxis: isTrackAxis(axis.id) ? /** @type {TrackAxis} */ (axis.id) : null };
  }

  const xAxis = options.xAxis ?? "time";
  return { definition: chartDefinition(options.kind), x: magnitude(xAxis), trackAxis: xAxis };
}

/**
 * Cabezal de la reproducción: una columna sobre t o s; con otro eje X, un
 * punto sobre la curva (puede ir y volver, así que no se atenúa nada).
 * @param {ChartSpec} spec
 * @param {Pick<SimulationState, "time" | "distance" | "speed" | "position"> | SimulationState | null} state
 * @returns {ChartHead | null}
 */
export function chartHead(spec, state) {
  if (!state) return null;
  const full = /** @type {SimulationState} */ (state);
  const { definition, x, trackAxis } = plotAxes(spec);
  if (trackAxis) return { column: x.read(full) };
  return { point: { x: x.read(full), y: definition.series[0].read(full) } };
}
