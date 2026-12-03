/**
 * Plugin de Chart.js que dibuja anotaciones sobre las gráficas físicas:
 * líneas horizontales de referencia, banda permitida, marcadores de
 * puntos críticos, marcadores de incumplimientos y bandas por tramo.
 * Con un cabezal de reproducción en columna, cada curva va sólida hasta él
 * y tenue después, con una línea vertical en el cabezal; con un cabezal en
 * punto (un eje X que va y vuelve), la curva va entera y sólida y el
 * cabezal es un punto sobre ella.
 *
 * Qué dibujar se declara en `chart.options.plugins.coasterAnnotations`
 * (ver `annotation-types.d.ts`).
 */

/** @typedef {import("chart.js").Chart} Chart */
/** @typedef {import("./annotation-types.js").CoasterAnnotations} CoasterAnnotations */
/** @typedef {import("./annotation-types.js").VerticalMarker} VerticalMarker */
/** @typedef {import("./chart-spec.js").ChartHead} ChartHead */

export const ANNOTATION_PLUGIN_ID = "coasterAnnotations";

const LINE_DASH = Object.freeze([6, 4]);
const MARKER_DASH = Object.freeze([4, 4]);
/** Tamaños a escala 1 (la gráfica en pantalla); una imagen grande los multiplica por `scale`. */
const LABEL_FONT_PX = 10;
const LABEL_PADDING = 3;
const LABEL_OFFSET = 4;
const EVENT_LABEL_HEIGHT = 14;
const SECTION_LABEL_FONT_PX = 9;
const DEFAULT_FONT_FAMILY = "system-ui, sans-serif";
const SECTION_TEXT_COLOR = "#9a86ac";
const DEFAULT_LINE_COLOR = "#ba6d77";
const DEFAULT_BAND_COLOR = "rgba(57,147,107,0.10)";
const DEFAULT_MARKER_COLOR = "#8a6ba5";
const DEFAULT_EVENT_COLOR = "#c9444e";
const DEFAULT_SECTION_COLOR = "rgba(128,80,200,0.06)";
const LABEL_BACKGROUND = "rgba(255,255,255,0.85)";
const HEAD_COLOR = "#3c2a55";
const HEAD_LINE_WIDTH = 1.5;
/** Punto del cabezal sobre una curva que va y vuelve (px a escala 1). */
const HEAD_POINT_RADIUS = 4;
const HEAD_POINT_BORDER = "#ffffff";
const HEAD_POINT_BORDER_WIDTH = 2;
/** Opacidad de lo que falta recorrer, después del cabezal. */
const FADED_ALPHA = 0.3;
/** Margen del recorte de las curvas alrededor del área (px): el trazo de una curva en el borde no se corta. */
const CLIP_MARGIN = 4;

/** Cabezal de la reproducción de cada gráfica: columna (unidad del eje x) o punto. */
const heads = new WeakMap();

/**
 * Fija el cabezal de una gráfica; null la deja entera y sólida.
 * @param {Chart} chart
 * @param {ChartHead | null} head
 */
export function setAnnotationHead(chart, head) {
  if (head === null) heads.delete(chart);
  else heads.set(chart, head);
}

/**
 * Familia tipográfica de las etiquetas (la del sistema de diseño).
 * @param {Chart} chart
 */
function fontFamilyOf(chart) {
  return annotationsOf(chart).fontFamily ?? DEFAULT_FONT_FAMILY;
}

/**
 * Factor de tamaño de etiquetas y trazos (1 en pantalla).
 * @param {Chart} chart
 */
function scaleOf(chart) {
  const scale = annotationsOf(chart).scale;
  return typeof scale === "number" && scale > 0 ? scale : 1;
}

/**
 * @param {Chart} chart
 * @returns {CoasterAnnotations}
 */
function annotationsOf(chart) {
  // Chart.js tipa sus opciones como parciales profundas; aquí se declaran completas.
  return /** @type {CoasterAnnotations} */ (
    /** @type {unknown} */ (chart.options.plugins?.coasterAnnotations ?? {})
  );
}

/**
 * Dibuja una etiqueta pequeña con fondo semitransparente.
 * @param {Chart} chart
 * @param {string} text
 * @param {number} x
 * @param {number} y
 * @param {string} color
 * @param {CanvasTextAlign} align
 * @param {CanvasTextBaseline} baseline
 */
function drawLabel(chart, text, x, y, color, align, baseline) {
  const ctx = chart.ctx;
  const scale = scaleOf(chart);
  const padding = LABEL_PADDING * scale;
  const height = EVENT_LABEL_HEIGHT * scale;

  ctx.save();
  ctx.font = `600 ${LABEL_FONT_PX * scale}px ${fontFamilyOf(chart)}`;
  ctx.textAlign = align;
  ctx.textBaseline = baseline;

  const width = ctx.measureText(text).width + 2 * padding;
  const left = align === "right" ? x - width : align === "center" ? x - width / 2 : x;
  const top = baseline === "bottom" ? y - height : y;

  ctx.fillStyle = LABEL_BACKGROUND;
  ctx.fillRect(left, top, width, height);
  ctx.fillStyle = color;
  ctx.fillText(text, x + (align === "left" ? padding : align === "right" ? -padding : 0), baseline === "bottom" ? y - padding : y + padding);
  ctx.restore();
}

/**
 * @param {Chart} chart
 * @param {CanvasRenderingContext2D} ctx
 */
function drawSectionBands(chart, ctx) {
  const { sections = [] } = annotationsOf(chart);
  const { chartArea, scales } = chart;
  const xScale = scales.x;

  if (!xScale || !sections.length) return;

  ctx.save();
  ctx.beginPath();
  ctx.rect(chartArea.left, chartArea.top, chartArea.width, chartArea.height);
  ctx.clip();

  sections.forEach((section, index) => {
    const left = xScale.getPixelForValue(section.from);
    const right = xScale.getPixelForValue(section.to);

    if (right < chartArea.left || left > chartArea.right) return;

    if (index % 2 === 0) {
      ctx.fillStyle = section.color ?? DEFAULT_SECTION_COLOR;
      ctx.fillRect(left, chartArea.top, right - left, chartArea.height);
    }

    ctx.save();
    ctx.font = `500 ${SECTION_LABEL_FONT_PX * scaleOf(chart)}px ${fontFamilyOf(chart)}`;
    ctx.fillStyle = SECTION_TEXT_COLOR;
    ctx.textAlign = "left";
    ctx.textBaseline = "bottom";

    const textWidth = ctx.measureText(section.label).width;

    const padding = LABEL_PADDING * scaleOf(chart);
    if (right - left > textWidth + 2 * padding) {
      ctx.fillText(section.label, left + padding, chartArea.bottom - padding);
    }

    ctx.restore();
  });

  ctx.restore();
}

/**
 * @param {Chart} chart
 * @param {CanvasRenderingContext2D} ctx
 */
function drawHorizontalBand(chart, ctx) {
  const { band } = annotationsOf(chart);
  const { chartArea, scales } = chart;
  const yScale = scales.y;

  if (!band || !yScale) return;

  const top = Math.max(chartArea.top, Math.min(yScale.getPixelForValue(band.to), yScale.getPixelForValue(band.from)));
  const bottom = Math.min(chartArea.bottom, Math.max(yScale.getPixelForValue(band.to), yScale.getPixelForValue(band.from)));

  if (bottom <= top) return;

  ctx.save();
  ctx.fillStyle = band.color ?? DEFAULT_BAND_COLOR;
  ctx.fillRect(chartArea.left, top, chartArea.width, bottom - top);
  ctx.restore();
}

/**
 * @param {Chart} chart
 * @param {CanvasRenderingContext2D} ctx
 */
function drawHorizontalLines(chart, ctx) {
  const { horizontalLines = [] } = annotationsOf(chart);
  const { chartArea, scales } = chart;
  const yScale = scales.y;

  if (!yScale) return;

  for (const line of horizontalLines) {
    const y = yScale.getPixelForValue(line.value);

    if (y < chartArea.top || y > chartArea.bottom) continue;

    const color = line.color ?? DEFAULT_LINE_COLOR;

    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = scaleOf(chart);
    ctx.setLineDash(LINE_DASH.map(length => length * scaleOf(chart)));
    ctx.beginPath();
    ctx.moveTo(chartArea.left, y);
    ctx.lineTo(chartArea.right, y);
    ctx.stroke();
    ctx.restore();

    const offset = LABEL_OFFSET * scaleOf(chart);
    drawLabel(chart, line.label, chartArea.right - offset, y - offset, color, "right", "bottom");
  }
}

/**
 * @param {Chart} chart
 * @param {CanvasRenderingContext2D} ctx
 * @param {VerticalMarker[]} markers
 * @param {string} defaultColor
 * @param {boolean} labelAtTop
 */
function drawVerticalMarkers(chart, ctx, markers, defaultColor, labelAtTop) {
  const { chartArea, scales } = chart;
  const xScale = scales.x;
  const scale = scaleOf(chart);

  if (!xScale) return;

  markers.forEach((marker, index) => {
    const x = xScale.getPixelForValue(marker.x);

    if (!Number.isFinite(x) || x < chartArea.left - 1 || x > chartArea.right + 1) return;

    const color = marker.color ?? defaultColor;

    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = (marker.dashed === false ? 1.5 : 1) * scale;
    ctx.setLineDash(marker.dashed === false ? [] : MARKER_DASH.map(length => length * scale));
    ctx.beginPath();
    ctx.moveTo(x, chartArea.top);
    ctx.lineTo(x, chartArea.bottom);
    ctx.stroke();
    ctx.restore();

    const y = labelAtTop
      ? chartArea.top + LABEL_OFFSET * scale
      : chartArea.top + (LABEL_OFFSET + EVENT_LABEL_HEIGHT * (1 + (index % 2))) * scale;

    drawLabel(chart, marker.label, x, y, color, "center", "top");
  });
}

/**
 * Píxel del cabezal, o null sin cabezal.
 * @param {Chart} chart
 * @returns {number | null}
 */
function headPixel(chart) {
  const head = heads.get(chart);
  if (head === undefined || !("column" in head) || !chart.scales.x) return null;
  const x = chart.scales.x.getPixelForValue(head.column);
  return Number.isFinite(x) ? x : null;
}

/**
 * Recorta el lienzo a las columnas de `from` a `to`, con el alto del área (y un margen para el trazo).
 * @param {Chart} chart
 * @param {number} from
 * @param {number} to
 */
function clipColumns(chart, from, to) {
  const margin = CLIP_MARGIN * scaleOf(chart);
  const { top, bottom } = chart.chartArea;
  chart.ctx.beginPath();
  chart.ctx.rect(from, top - margin, Math.max(0, to - from), bottom - top + 2 * margin);
  chart.ctx.clip();
}

/**
 * Línea vertical del cabezal de la reproducción, de arriba abajo del área.
 * @param {Chart} chart
 * @param {CanvasRenderingContext2D} ctx
 */
function drawHead(chart, ctx) {
  const x = headPixel(chart);
  const { chartArea } = chart;
  if (x === null || x < chartArea.left - 1 || x > chartArea.right + 1) return;

  ctx.save();
  ctx.strokeStyle = HEAD_COLOR;
  ctx.lineWidth = HEAD_LINE_WIDTH * scaleOf(chart);
  ctx.beginPath();
  ctx.moveTo(x, chartArea.top);
  ctx.lineTo(x, chartArea.bottom);
  ctx.stroke();
  ctx.restore();
}

/**
 * Punto del cabezal sobre la curva (cuando el eje X no avanza con el recorrido).
 * @param {Chart} chart
 * @param {CanvasRenderingContext2D} ctx
 */
function drawHeadPoint(chart, ctx) {
  const head = heads.get(chart);
  if (head === undefined || !("point" in head) || !chart.scales.x || !chart.scales.y) return;
  const x = chart.scales.x.getPixelForValue(head.point.x);
  const y = chart.scales.y.getPixelForValue(head.point.y);
  const { chartArea } = chart;
  const outside = x < chartArea.left - 1 || x > chartArea.right + 1 || y < chartArea.top - 1 || y > chartArea.bottom + 1;
  if (!Number.isFinite(x) || !Number.isFinite(y) || outside) return;

  const scale = scaleOf(chart);
  ctx.save();
  ctx.fillStyle = HEAD_COLOR;
  ctx.strokeStyle = HEAD_POINT_BORDER;
  ctx.lineWidth = HEAD_POINT_BORDER_WIDTH * scale;
  ctx.beginPath();
  ctx.arc(x, y, HEAD_POINT_RADIUS * scale, 0, 2 * Math.PI);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

/** @type {import("chart.js").Plugin<"line">} */
export const coasterAnnotationsPlugin = {
  id: ANNOTATION_PLUGIN_ID,

  beforeDatasetsDraw(chart) {
    drawSectionBands(chart, chart.ctx);
    drawHorizontalBand(chart, chart.ctx);
  },

  // Con cabezal, Chart.js dibuja cada curva solo hasta él; después del cabezal se dibuja otra vez, tenue.
  beforeDatasetDraw(chart) {
    const x = headPixel(chart);
    if (x === null) return;
    chart.ctx.save();
    clipColumns(chart, chart.chartArea.left - CLIP_MARGIN * scaleOf(chart), x);
  },

  afterDatasetDraw(chart, args) {
    const x = headPixel(chart);
    if (x === null) return;
    const ctx = chart.ctx;
    ctx.restore();
    ctx.save();
    clipColumns(chart, x, chart.chartArea.right + CLIP_MARGIN * scaleOf(chart));
    ctx.globalAlpha *= FADED_ALPHA;
    args.meta.controller.draw();
    ctx.restore();
  },

  afterDatasetsDraw(chart) {
    const { markers = [], events = [] } = annotationsOf(chart);

    drawHorizontalLines(chart, chart.ctx);
    drawVerticalMarkers(chart, chart.ctx, markers, DEFAULT_MARKER_COLOR, true);
    drawVerticalMarkers(chart, chart.ctx, events, DEFAULT_EVENT_COLOR, false);
    drawHead(chart, chart.ctx);
    drawHeadPoint(chart, chart.ctx);
  }
};
