/**
 * Clic contra arrastre: un gesto que se movió menos que esto es un clic (el
 * temblor del mouse no cuenta). Lo usan el lienzo (paneo) y las manijas
 * (soltar un arrastre no elige ni abre el menú).
 */
export const DRAG_THRESHOLD_PX = 4;
/** Con el dedo el toque rueda más: menos que esto sigue siendo un toque (margen habitual de las pantallas táctiles). */
export const TOUCH_DRAG_THRESHOLD_PX = 10;

/** Dónde se apretó (px de pantalla), con el tipo de puntero (`PointerEvent.pointerType`) si se sabe. */
interface PressPoint {
  x: number;
  y: number;
  pointerType?: string;
}

interface ScreenPoint {
  x: number;
  y: number;
}

/** ¿Ya se movió lo bastante desde que se apretó como para ser un arrastre? */
export function isDrag(start: PressPoint, now: ScreenPoint): boolean {
  const threshold = start.pointerType === "touch" ? TOUCH_DRAG_THRESHOLD_PX : DRAG_THRESHOLD_PX;
  return Math.hypot(now.x - start.x, now.y - start.y) >= threshold;
}
