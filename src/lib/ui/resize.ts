/**
 * Cambiar un tamaño con el teclado o arrastrando, sin salir de sus límites
 * (el borde del panel de gráficas).
 */

export interface SizeLimits {
  min: number;
  max: number;
}

/** Paso de las flechas (px) y cuánto lo multiplica Shift. */
export const RESIZE_STEP_PX = 16;
export const RESIZE_SHIFT_FACTOR = 4;

/** Qué hace cada flecha: arriba agranda, abajo achica. */
const KEY_DIRECTION: Readonly<Record<string, number>> = Object.freeze({ ArrowUp: 1, ArrowDown: -1 });

/** `value` dentro de los límites; si el máximo quedara bajo el mínimo, el mínimo. */
export function clampSize(value: number, limits: SizeLimits): number {
  return Math.max(limits.min, Math.min(limits.max, value));
}

/** El tamaño después de una tecla; null si la tecla no cambia el tamaño. */
export function resizeByKey(key: string, shift: boolean, value: number, limits: SizeLimits): number | null {
  const direction = KEY_DIRECTION[key];
  if (direction === undefined) return null;
  const step = RESIZE_STEP_PX * (shift ? RESIZE_SHIFT_FACTOR : 1);
  return clampSize(value + direction * step, limits);
}
