/**
 * Medidas del panel de gráficas: columnas de la grilla según su ancho y el
 * alto del área de las gráficas.
 */

/** Ancho del panel desde el que caben cuatro tarjetas por fila (px). */
export const FOUR_COLUMNS_MIN_PX = 960;
/** Ancho del panel desde el que caben dos (px); por debajo, una (el teléfono). */
export const TWO_COLUMNS_MIN_PX = 520;

/** Alto mínimo de una tarjeta: el encabezado y una gráfica que se alcanza a leer (px). */
export const CHART_CARD_MIN_PX = 150;

/** Alto del área de las gráficas (px): 360 deja la grilla 4 × 2 entera a 1440 × 900. */
export const TELEMETRY_HEIGHT_PX = Object.freeze({ default: 360, min: 200 });

/** Columnas de la grilla: 8 tarjetas en 4, 2 o 1 columnas dan siempre filas parejas. */
export function chartColumns(width: number): 1 | 2 | 4 {
  if (width >= FOUR_COLUMNS_MIN_PX) return 4;
  if (width >= TWO_COLUMNS_MIN_PX) return 2;
  return 1;
}
