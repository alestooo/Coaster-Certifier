/**
 * Gráficas físicas en tiempo real (Chart.js).
 *
 * API pública consumida por la interfaz:
 *   createPhysicsChart(canvas, kind) → Chart
 *   updatePhysicsChart(chart, history, options)
 *   setChartHead(chart, head)    cabezal de la reproducción: columna (lo que falta, tenue) o punto
 *   chartSpecs, specTitle, specFileId, chartHead, plotAxes   qué grafica cada tarjeta (chart-spec.js)
 *   MAGNITUDES, magnitude, axisTitle                          magnitudes de la personalizada
 *   destroyPhysicsChart(chart)
 *   renderChartImage(kind, history, options, size?, title?) → data URL PNG de tamaño fijo
 */
export { CHART_KINDS, CHART_PALETTE, chartDefinition, customDefinition, customChartTitle } from "./definitions.js";
export { MAGNITUDES, magnitude, isTrackAxis, axisTitle } from "./magnitudes.js";
export { CUSTOM_KIND, DEFAULT_CHART_VIEW, chartSpecs, specTitle, specFileId, chartHead, plotAxes } from "./chart-spec.js";
export { decimateHistory, DEFAULT_MAX_POINTS } from "./decimate.js";
export { coasterAnnotationsPlugin, ANNOTATION_PLUGIN_ID } from "./annotations.js";

export {
  createPhysicsChart,
  updatePhysicsChart,
  destroyPhysicsChart,
  setChartHead,
  formatNumber
} from "./physicsChart.js";

export { CHART_IMAGE_SIZE, chartImageStyle, renderChartImage } from "./image.js";
