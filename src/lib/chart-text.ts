/**
 * Textos de las gráficas de telemetría.
 */
import { formatNumber } from "../ui/format";

/** Decimales del extremo del eje en la descripción (s o m). */
const RANGE_DIGITS = 1;

/**
 * Descripción de una gráfica para lectores de pantalla: la magnitud, el eje
 * y hasta dónde llega el recorrido que muestra.
 */
export function chartAriaLabel(label: string, xAxis: "time" | "distance", history: readonly { time: number; distance: number }[]): string {
  const subject = xAxis === "time" ? `${label} en función del tiempo` : `${label} del recorrido`;
  if (history.length === 0) return subject;

  const end = history.reduce((farthest, state) => Math.max(farthest, xAxis === "time" ? state.time : state.distance), 0);
  return `${subject}, de 0 a ${formatNumber(end, RANGE_DIGITS)} ${xAxis === "time" ? "s" : "m"}`;
}

/**
 * Descripción de la gráfica personalizada: su título y el rango que cubre
 * su eje X (que no tiene por qué empezar en 0).
 */
export function customChartAriaLabel<T>(title: string, axis: { unit: string; read: (state: T) => number }, history: readonly T[]): string {
  if (history.length === 0) return title;

  const values = history.map(axis.read).filter(Number.isFinite);
  if (values.length === 0) return title;
  const low = values.reduce((min, value) => Math.min(min, value), Infinity);
  const high = values.reduce((max, value) => Math.max(max, value), -Infinity);
  return `${title}, de ${formatNumber(low, RANGE_DIGITS)} a ${formatNumber(high, RANGE_DIGITS)} ${axis.unit}`;
}

