/**
 * Medidas del panel de gráficas: columnas de la grilla según su ancho y el
 * alto del área de las gráficas (sus límites y el que se recuerda).
 */
import type { KeyValueStorage } from "./browser-storage";
import { clampSize, type SizeLimits } from "./ui/resize";

/** Ancho del panel desde el que caben cuatro tarjetas por fila (px). */
export const FOUR_COLUMNS_MIN_PX = 960;
/** Ancho del panel desde el que caben dos (px); por debajo, una (el teléfono). */
export const TWO_COLUMNS_MIN_PX = 520;

/** Alto mínimo de una tarjeta: el encabezado y una gráfica que se alcanza a leer (px). */
export const CHART_CARD_MIN_PX = 150;

/** Alto del área de las gráficas (px): 360 deja la grilla 4 × 2 entera a 1440 × 900; en ventanas bajas, menos. */
export const TELEMETRY_HEIGHT_PX = Object.freeze({ default: 360, min: 200 });
/** En una ventana baja, el alto por defecto es esta fracción de la ventana. */
export const TELEMETRY_DEFAULT_RATIO = 0.4;
/** Barra del taller y fila de estado de las gráficas, que el panel no puede tapar (px, con margen). */
export const WORKSHOP_CHROME_PX = 100;
/** Lo mínimo que el panel deja al lienzo (px). */
export const STAGE_MIN_PX = 200;
/** Ancho y alto de ventana desde los que el panel arranca abierto (px): más bajo, el lienzo quedaría chico. */
export const CHARTS_OPEN_MIN_PX = Object.freeze({ width: 701, height: 600 });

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

/**
 * Límites del alto en una ventana de ese alto: hasta el 65 % de la ventana,
 * dejándole al lienzo STAGE_MIN_PX; el máximo nunca queda bajo el mínimo.
 */
export function telemetryHeightLimits(windowHeight: number): SizeLimits {
  const min = TELEMETRY_HEIGHT_PX.min;
  const room = windowHeight - WORKSHOP_CHROME_PX - STAGE_MIN_PX;
  return { min, max: Math.max(min, Math.min(Math.floor(windowHeight * TELEMETRY_MAX_RATIO), room)) };
}

/** Alto con que abre el panel si la persona no eligió otro: 360 px, o el 40 % de una ventana baja. */
export function defaultTelemetryHeight(windowHeight: number): number {
  return clampSize(Math.min(TELEMETRY_HEIGHT_PX.default, Math.round(windowHeight * TELEMETRY_DEFAULT_RATIO)), telemetryHeightLimits(windowHeight));
}

/** El panel arranca abierto en una ventana ancha y alta; en el teléfono o en una ventana baja, cerrado. */
export function chartsOpenByDefault(windowWidth: number, windowHeight: number): boolean {
  return windowWidth >= CHARTS_OPEN_MIN_PX.width && windowHeight >= CHARTS_OPEN_MIN_PX.height;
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

/** Olvida el alto elegido: vuelve el de por defecto, que sigue a la ventana. Nunca lanza. */
export function forgetTelemetryHeight(storage: Pick<Storage, "removeItem"> | null): void {
  try {
    storage?.removeItem(TELEMETRY_HEIGHT_STORAGE_KEY);
  } catch {
    // Almacenamiento bloqueado: el alto elegido vuelve al recargar.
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
