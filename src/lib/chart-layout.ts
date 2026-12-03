/**
 * Medidas del panel de gráficas: columnas de la grilla según su ancho y el
 * alto del área de las gráficas (sus límites y el que se recuerda).
 */
import type { KeyValueStorage } from "./browser-storage";
import type { SizeLimits } from "./ui/resize";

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

/** Dónde se recuerda el alto que eligió la persona. */
export const TELEMETRY_HEIGHT_STORAGE_KEY = "coaster-certifier:graficas-alto";
/** El panel no pasa de esta fracción de la ventana: el lienzo siempre queda a la vista. */
export const TELEMETRY_MAX_RATIO = 0.65;

/** Límites del alto en una ventana de ese alto; el máximo nunca queda bajo el mínimo. */
export function telemetryHeightLimits(windowHeight: number): SizeLimits {
  const min = TELEMETRY_HEIGHT_PX.min;
  return { min, max: Math.max(min, Math.floor(windowHeight * TELEMETRY_MAX_RATIO)) };
}

/** El alto guardado, si es un número positivo; si no (o el almacenamiento falla), null. */
export function loadTelemetryHeight(storage: Pick<KeyValueStorage, "getItem"> | null): number | null {
  try {
    const raw = storage?.getItem(TELEMETRY_HEIGHT_STORAGE_KEY);
    if (!raw) return null;
    const value = Number(raw);
    return Number.isFinite(value) && value > 0 ? value : null;
  } catch {
    return null;
  }
}

/** Recuerda el alto (en px enteros); si el almacenamiento falla, solo se pierde el recuerdo. */
export function saveTelemetryHeight(storage: Pick<KeyValueStorage, "setItem"> | null, height: number): void {
  try {
    storage?.setItem(TELEMETRY_HEIGHT_STORAGE_KEY, String(Math.round(height)));
  } catch {
    // Almacenamiento lleno o bloqueado: el alto vale hasta recargar.
  }
}
