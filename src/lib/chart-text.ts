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
