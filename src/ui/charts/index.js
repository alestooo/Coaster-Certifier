/**
 * Gráficas físicas en tiempo real (Chart.js).
 *
 * API pública consumida por la interfaz:
 *   createPhysicsChart(canvas, kind) → Chart
 *   updatePhysicsChart(chart, history, options)
 *   setChartHead(chart, head)    cabezal de la reproducción (lo que falta, tenue)
 *   destroyPhysicsChart(chart)
 *   renderChartImage(kind, history, options, size?, title?) → data URL PNG de tamaño fijo
 */
export { CHART_KINDS, CHART_PALETTE, chartDefinition } from "./definitions.js";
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
