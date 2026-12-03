/**
 * Creación y actualización de las gráficas físicas con Chart.js.
 * La interfaz solo entrega el historial de estados; aquí no se calcula
 * ninguna magnitud física.
 */
import { Chart, LineController, LineElement, PointElement, LinearScale, Legend, Tooltip, Title } from "chart.js";

// Solo lo que usan las gráficas: con «chart.js/auto» viajaban también barras, tortas, radares y escalas de tiempo.
Chart.register(LineController, LineElement, PointElement, LinearScale, Legend, Tooltip, Title);

import { chartDefinition, yAxisRange, legendLabel, CHART_PALETTE } from "./definitions.js";
import { plotAxes } from "./chart-spec.js";
import { axisTitle } from "./magnitudes.js";
import { decimateHistory, DEFAULT_MAX_POINTS } from "./decimate.js";
import { coasterAnnotationsPlugin, setAnnotationHead } from "./annotations.js";
import { readChartTheme, resolveColor } from "./chart-theme.js";

/**
 * @typedef {import("../../physics/integration/step.js").SimulationState} SimulationState
 * @typedef {import("../../physics/config.js").SimulationConfig} SimulationConfig
 * @typedef {import("../../physics/track/builder.js").Track} Track
 * @typedef {import("../../physics/evaluation/criteria.js").ViolationEvent} ViolationEvent
 * @typedef {import("chart.js").Chart<"line", {x: number, y: number}[]>} PhysicsChart
 * @typedef {import("./annotation-types.js").VerticalMarker} VerticalMarker
 * @typedef {import("./chart-spec.js").CustomAxes} CustomAxes
 * @typedef {import("./chart-spec.js").ChartHead} ChartHead
 * @typedef {import("./chart-spec.js").TrackAxis} TrackAxis
 * @typedef {ReturnType<typeof plotAxes>} PlotAxes
 */

/**
 * @typedef {Object} UpdateOptions
 * @property {string} kind Tipo de gráfica (ver CHART_KINDS) o «custom».
 * @property {"time"|"distance"} [xAxis] Magnitud del eje horizontal de una gráfica fija.
 * @property {CustomAxes} [custom] Magnitudes de Y y de X de la gráfica personalizada.
 * @property {SimulationConfig} config Configuración resuelta.
 * @property {Track} [track] Trazado construido.
 * @property {ReadonlyArray<ViolationEvent>} [events] Incumplimientos a marcar.
 * @property {boolean} [markers] Dibujar los puntos críticos A–F.
 * @property {boolean} [sections] Sombrear los tramos del trazado.
 * @property {number} [maxPoints] Máximo de puntos dibujados.
 */

/**
 * @typedef {Object} ChartImageStyle
 * @property {number} font Letra de ejes y leyenda (px).
 * @property {number} title Letra del título (px).
 * @property {number} line Grosor de las curvas (px).
 * @property {number} padding Margen alrededor de la gráfica (px).
 */

/**
 * @typedef {Object} CreateOptions
 * @property {ChartImageStyle} [style] Gráfica para un archivo: tamaño fijo del lienzo, sin animación ni interacción, fondo opaco y letra a esta escala.
 * @property {string} [title] Título dibujado arriba (solo en imágenes).
 */

/** Letra de las gráficas en pantalla (px); las etiquetas de anotación escalan respecto de ella. */
const SCREEN_FONT_SIZE = 12;
/** Leyenda de las tarjetas, que son bajas: cajas y letra más chicas, poco aire y las etiquetas cortas (px). */
const SCREEN_LEGEND = Object.freeze({ box: 10, padding: 8, font: 11 });
/** Fondo de las imágenes: el de las tarjetas; blanco si el token no está. */
const IMAGE_BACKGROUND = "var(--surface)";
const IMAGE_BACKGROUND_FALLBACK = "#ffffff";

/** Estilo de imagen de cada gráfica creada para un archivo. */
const imageStyles = new WeakMap();

/** @type {import("chart.js").Plugin<"line">} */
const imageBackgroundPlugin = {
  id: "imageBackground",
  beforeDraw(chart) {
    if (!imageStyles.has(chart)) return;
    const { ctx, width, height } = chart;
    ctx.save();
    ctx.globalCompositeOperation = "destination-over";
    ctx.fillStyle = resolveColor(IMAGE_BACKGROUND) === IMAGE_BACKGROUND ? IMAGE_BACKGROUND_FALLBACK : resolveColor(IMAGE_BACKGROUND);
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
  }
};

/** Ejes vigentes de cada gráfica: el tooltip nombra la x y la unidad de y con ellos. */
const plots = new WeakMap();
const LINE_WIDTH = 2;
const MAX_DECIMALS = 2;

/**
 * @param {number} value
 * @returns {string}
 */
export function formatNumber(value) {
  if (!Number.isFinite(value)) return "—";

  // Signo «−» y sin «-0», como el resto de la interfaz.
  return value.toLocaleString("es-CR", { maximumFractionDigits: MAX_DECIMALS, signDisplay: "negative" }).replace("-", "−");
}

/**
 * Opciones que cambian en una gráfica hecha para un archivo: el lienzo
 * conserva su tamaño, y letra, trazos y márgenes siguen al estilo pedido.
 * @param {ChartImageStyle} style
 * @param {string | undefined} title
 * @param {{text: string}} theme
 */
function imageOptions(style, title, theme) {
  const font = { size: style.font };
  return {
    responsive: false,
    devicePixelRatio: 1,
    events: [],
    layout: { padding: style.padding },
    font,
    title: {
      display: Boolean(title),
      text: title ?? "",
      color: theme.text,
      font: { size: style.title, weight: /** @type {const} */ ("bold") },
      padding: { top: 0, bottom: style.padding / 2 }
    },
    legend: { labels: { font, boxWidth: Math.round(style.font * 1.4) } }
  };
}

/**
 * Crea una gráfica vacía configurada para el tipo indicado.
 *
 * @param {HTMLCanvasElement} canvas
 * @param {string} [kind]
 * @param {CreateOptions} [options]
 * @returns {PhysicsChart}
 */
export function createPhysicsChart(canvas, kind = "speed", options = {}) {
  const definition = chartDefinition(kind);
  // Fuente y colores de los ejes salen de los tokens: la gráfica sigue al sistema de diseño.
  const theme = readChartTheme();
  Chart.defaults.font.family = theme.font;
  const image = options.style ? imageOptions(options.style, options.title, theme) : null;

  /** @type {import("chart.js").ChartConfiguration<"line", {x: number, y: number}[]>} */
  const configuration = {
    type: "line",
    data: { datasets: [] },
    plugins: [coasterAnnotationsPlugin, imageBackgroundPlugin],
    options: {
      responsive: !image,
      maintainAspectRatio: false,
      devicePixelRatio: image?.devicePixelRatio,
      events: image?.events,
      layout: image?.layout,
      animation: false,
      parsing: false,
      normalized: true,
      interaction: { mode: "nearest", axis: "x", intersect: false },
      elements: {
        point: { radius: 0, hitRadius: 6 },
        line: { borderWidth: LINE_WIDTH, tension: 0 }
      },
      scales: {
        x: {
          type: "linear",
          title: { display: true, text: axisTitle("time"), color: theme.text, font: image?.font },
          grid: { color: theme.grid },
          ticks: { color: theme.text, maxTicksLimit: 10, font: image?.font, callback: value => formatNumber(Number(value)) }
        },
        y: {
          type: "linear",
          title: { display: true, text: definition.yTitle, color: theme.text, font: image?.font },
          grid: { color: theme.grid },
          ticks: { color: theme.text, font: image?.font, callback: value => formatNumber(Number(value)) }
        }
      },
      plugins: {
        title: image?.title ?? { display: false },
        legend: {
          display: definition.showLegend,
          position: "bottom",
          labels: image
            ? { color: theme.text, boxWidth: image.legend.labels.boxWidth, usePointStyle: false, font: image.font }
            : {
                color: theme.text,
                boxWidth: SCREEN_LEGEND.box,
                boxHeight: SCREEN_LEGEND.box,
                padding: SCREEN_LEGEND.padding,
                usePointStyle: false,
                font: { size: SCREEN_LEGEND.font },
                generateLabels: chart => {
                  const { series } = plotOf(chart, kind).definition;
                  return Chart.defaults.plugins.legend.labels
                    .generateLabels(chart)
                    .map(item => ({ ...item, text: legendLabel(series[item.datasetIndex ?? -1] ?? { label: item.text }, true) }));
                }
              }
        },
        tooltip: {
          callbacks: {
            title: items => {
              const first = items[0];
              if (!first) return "";

              const { x } = plotOf(first.chart, kind);
              return `${x.symbol} = ${formatNumber(Number(first.parsed.x))} ${x.unit}`;
            },
            label: item => `${item.dataset.label}: ${formatNumber(Number(item.parsed.y))} ${plotOf(item.chart, kind).definition.unit}`
          }
        },
        coasterAnnotations: { fontFamily: theme.font, scale: options.style ? options.style.font / SCREEN_FONT_SIZE : 1 }
      }
    }
  };

  const chart = new Chart(canvas, configuration);
  if (options.style) imageStyles.set(chart, options.style);
  return chart;
}

/**
 * Los ejes vigentes de una gráfica (los de su tipo hasta el primer `update`).
 * @param {import("chart.js").Chart} chart
 * @param {string} kind
 * @returns {PlotAxes}
 */
function plotOf(chart, kind) {
  return plots.get(chart) ?? plotAxes({ kind });
}

/**
 * Valor del eje horizontal de un estado.
 * @param {SimulationState} state
 * @param {"time"|"distance"} xAxis
 */
function readX(state, xAxis) {
  return xAxis === "distance" ? state.distance : state.time;
}

/**
 * Convierte una coordenada s del trazado al eje horizontal elegido.
 * Con eje temporal usa el primer estado que alcanza esa posición.
 *
 * @param {ReadonlyArray<SimulationState>} history
 * @param {number} distance
 * @param {"time"|"distance"} xAxis
 * @returns {number | null}
 */
function distanceToX(history, distance, xAxis) {
  if (xAxis === "distance") return distance;

  const reached = history.find(state => state.distance >= distance);
  return reached ? reached.time : null;
}

/**
 * @param {ReadonlyArray<SimulationState>} history
 * @param {UpdateOptions} options
 * @param {"time"|"distance"} xAxis
 * @returns {VerticalMarker[]}
 */
function criticalPointMarkers(history, options, xAxis) {
  if (!options.markers || !options.track) return [];

  return options.track.markers.flatMap(marker => {
    const x = distanceToX(history, marker.distance, xAxis);
    return x === null ? [] : [{ x, label: marker.label, dashed: true }];
  });
}

/**
 * @param {UpdateOptions} options
 * @param {"time"|"distance"} xAxis
 * @returns {VerticalMarker[]}
 */
function eventMarkers(options, xAxis) {
  return (options.events ?? []).map(event => ({
    x: xAxis === "distance" ? event.position : event.time,
    label: `${formatNumber(event.value)} ${event.unit}`,
    color: resolveColor(CHART_PALETTE.marker),
    dashed: false
  }));
}

/**
 * @param {ReadonlyArray<SimulationState>} history
 * @param {UpdateOptions} options
 * @param {"time"|"distance"} xAxis
 */
function sectionBands(history, options, xAxis) {
  if (!options.sections || !options.track) return [];

  return options.track.sections.flatMap(section => {
    const from = distanceToX(history, section.start, xAxis);
    const to = distanceToX(history, section.end, xAxis) ?? readX(history[history.length - 1], xAxis);
    return from === null ? [] : [{ from, to, label: section.name, color: resolveColor(CHART_PALETTE.section) }];
  });
}

/**
 * @param {ReadonlyArray<SimulationState>} history
 * @param {UpdateOptions} options
 * @param {"time"|"distance"} xAxis
 * @returns {VerticalMarker[]}
 */
function brakeMarker(history, options, xAxis) {
  if (!options.track) return [];

  const x = distanceToX(history, options.track.brakeStart, xAxis);
  return x === null ? [] : [{ x, label: "Inicio del frenado (E)", color: resolveColor(CHART_PALETTE.elastic), dashed: true }];
}

/**
 * Actualiza series, ejes y anotaciones de una gráfica existente.
 *
 * @param {PhysicsChart} chart
 * @param {ReadonlyArray<SimulationState>} history Estados consecutivos.
 * @param {UpdateOptions} options
 */
export function updatePhysicsChart(chart, history, options) {
  const plot = plotAxes(options);
  const { definition, x, trackAxis } = plot;
  const points = decimateHistory(history, options.maxPoints ?? DEFAULT_MAX_POINTS);
  const lineScale = imageStyles.has(chart) ? imageStyles.get(chart).line / LINE_WIDTH : 1;
  plots.set(chart, plot);

  chart.data.datasets = definition.series.map(series => ({
    label: series.label,
    borderColor: resolveColor(series.color),
    backgroundColor: resolveColor(series.color),
    borderDash: series.dashed ? [5 * lineScale, 5 * lineScale] : [],
    borderWidth: (series.width ?? LINE_WIDTH) * lineScale,
    data: points.map(state => ({ x: x.read(state), y: series.read(state) }))
  }));

  const values = chart.data.datasets.flatMap(dataset => dataset.data.map(point => point.y));
  const range = yAxisRange(definition.rangeKind ?? definition.id, options.config, values);
  const scales = chart.options.scales;

  if (scales?.x) {
    // Con parsing: false Chart.js toma el rango de X del primer y el último punto; una X que va y vuelve necesita el de todos.
    const xs = chart.data.datasets.flatMap(dataset => dataset.data.map(point => point.x)).filter(Number.isFinite);
    scales.x.suggestedMin = xs.length ? xs.reduce((low, value) => Math.min(low, value), Infinity) : undefined;
    scales.x.suggestedMax = xs.length ? xs.reduce((high, value) => Math.max(high, value), -Infinity) : undefined;
  }
  if (scales?.x?.title) scales.x.title.text = axisTitle(x.id);
  // Con parsing: false Chart.js da los datos por ordenados en x y busca el punto por bisección; una x que va y vuelve necesita buscar en las dos direcciones.
  if (chart.options.interaction) chart.options.interaction.axis = trackAxis ? "x" : "xy";

  if (scales?.y) {
    if (scales.y.title) scales.y.title.text = definition.yTitle;
    scales.y.suggestedMin = range.suggestedMin;
    scales.y.suggestedMax = range.suggestedMax;
  }

  if (chart.options.plugins) {
    if (chart.options.plugins.legend) chart.options.plugins.legend.display = definition.showLegend;

    chart.options.plugins.coasterAnnotations = {
      fontFamily: chart.options.plugins.coasterAnnotations?.fontFamily,
      scale: chart.options.plugins.coasterAnnotations?.scale,
      horizontalLines: definition.references(options.config).map(line => ({ ...line, color: line.color && resolveColor(line.color) })),
      band: definition.band(options.config),
      // Marcas, incumplimientos y tramos se ubican sobre el recorrido: solo con X = t o s.
      markers: trackAxis
        ? [...criticalPointMarkers(history, options, trackAxis), ...(definition.brakeMarker ? brakeMarker(history, options, trackAxis) : [])]
        : [],
      events: trackAxis ? eventMarkers(options, trackAxis) : [],
      sections: trackAxis ? sectionBands(history, options, trackAxis) : []
    };
  }

  // "none" omite la animación tanto al cambiar de tipo como al añadir datos.
  chart.update("none");
}

/**
 * Mueve el cabezal de la reproducción: lo recorrido sólido, lo que falta
 * tenue y una línea vertical en el cabezal. Solo vuelve a dibujar: no arma
 * ni recalcula datos, escalas ni diseño (con varias gráficas a la vez,
 * `update` en cada movimiento no entra en un cuadro). Las imágenes del
 * informe no lo usan: van enteras y sólidas.
 * Con un eje X que no avanza con el recorrido, el cabezal es un punto.
 * @param {PhysicsChart} chart
 * @param {ChartHead | null} head Columna en la unidad del eje x (s o m) o punto (x, y); null, sin cabezal.
 */
export function setChartHead(chart, head) {
  setAnnotationHead(chart, head);
  chart.draw();
}

/**
 * Libera los recursos de la gráfica.
 * @param {PhysicsChart | undefined | null} chart
 */
export function destroyPhysicsChart(chart) {
  chart?.destroy();
}
