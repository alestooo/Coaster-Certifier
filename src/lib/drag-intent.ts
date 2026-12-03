/**
 * Clic contra arrastre: un gesto que se movió menos que esto es un clic (el
 * temblor del dedo o del mouse no cuenta). Lo usan el lienzo (paneo) y las
 * manijas (soltar un arrastre no elige ni abre el menú).
 */
export const DRAG_THRESHOLD_PX = 4;

interface ScreenPoint {
  x: number;
  y: number;
}

/** ¿Ya se movió lo bastante desde que se apretó como para ser un arrastre? */
export function isDrag(start: ScreenPoint, now: ScreenPoint): boolean {
  return Math.hypot(now.x - start.x, now.y - start.y) >= DRAG_THRESHOLD_PX;
}
