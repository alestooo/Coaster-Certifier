/**
 * Gráficas como imagen de tamaño fijo, para descargarlas o ponerlas en el
 * informe: se dibujan en un lienzo fuera de la pantalla, así que el archivo
 * no depende del tamaño de la ventana ni de la tarjeta.
 */
import { createPhysicsChart, updatePhysicsChart, destroyPhysicsChart } from "./physicsChart.js";

/** @typedef {import("./physicsChart.js").UpdateOptions} UpdateOptions */
/** @typedef {import("./physicsChart.js").ChartImageStyle} ChartImageStyle */
/** @typedef {{width: number, height: number}} ImageSize */

/** Tamaño de las imágenes: 16:9, nítido en una hoja A4 y en una presentación. */
export const CHART_IMAGE_SIZE = Object.freeze({ width: 1600, height: 900 });

/** Estilo a 1600 px de ancho; otros anchos lo escalan en proporción. */
const BASE_STYLE = Object.freeze({ font: 22, title: 30, line: 3, padding: 32 });

/** Puntos dibujados en una imagen (más que en pantalla: es más ancha). */
export const IMAGE_MAX_POINTS = 4000;

/**
 * Letra, título, trazo y margen para una imagen del tamaño dado.
 * @param {ImageSize} size
 * @returns {ChartImageStyle}
 */
export function chartImageStyle(size) {
  const factor = size.width / CHART_IMAGE_SIZE.width;
  return {
    font: Math.round(BASE_STYLE.font * factor),
    title: Math.round(BASE_STYLE.title * factor),
    line: Math.max(1, Math.round(BASE_STYLE.line * factor)),
    padding: Math.round(BASE_STYLE.padding * factor)
  };
}

/**
 * Dibuja una gráfica en un lienzo fuera de la pantalla y la devuelve como PNG.
 * @param {string} kind Tipo de gráfica (ver CHART_KINDS).
 * @param {ReadonlyArray<import("./physicsChart.js").SimulationState>} history
 * @param {Omit<UpdateOptions, "kind" | "maxPoints">} options
 * @param {ImageSize} [size]
 * @param {string} [title]
 * @returns {Promise<string>} Data URL PNG.
 */
export async function renderChartImage(kind, history, options, size = CHART_IMAGE_SIZE, title) {
  // La letra del sistema de diseño tiene que estar cargada antes de dibujar.
  await document.fonts?.ready;

  const canvas = document.createElement("canvas");
  canvas.width = size.width;
  canvas.height = size.height;
  const chart = createPhysicsChart(canvas, kind, { style: chartImageStyle(size), title });

  try {
    updatePhysicsChart(chart, history, { ...options, kind, maxPoints: IMAGE_MAX_POINTS });
    return chart.toBase64Image("image/png");
  } finally {
    destroyPhysicsChart(chart);
  }
}
