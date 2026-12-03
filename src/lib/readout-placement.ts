/**
 * Dónde va la lectura de una manija: en una esquina alrededor del punto, sin
 * tapar la manija ni lo que hay que esquivar (el menú del elemento, la
 * etiqueta del valor) y dentro del lienzo.
 */
import type { Box, Size } from "./toolbar-placement";

/** Margen entre la lectura y el borde del lienzo (px). */
const EDGE_PX = 4;

export interface ReadoutPosition {
  left: number;
  top: number;
}

/**
 * Esquinas en orden: arriba-derecha, arriba-izquierda, abajo-derecha y
 * abajo-izquierda, a `clearance` px del punto. Gana la primera que entra y no
 * se cruza con `avoid`. Si ninguna entra entera, la primera que entra en
 * vertical (sin cruces si puede), corrida en horizontal: queda arriba o abajo
 * de la manija, sin taparla. Si el lienzo es más bajo que eso, arriba-derecha
 * acotada a los bordes.
 */
export function readoutPlacement(at: { x: number; y: number }, card: Size, canvas: Size, avoid: readonly Box[], clearance: number): ReadoutPosition {
  const { width, height } = card;
  const above = at.y - clearance - height;
  const below = at.y + clearance;
  const right = at.x + clearance;
  const left = at.x - clearance - width;
  const candidates: ReadoutPosition[] = [
    { left: right, top: above },
    { left, top: above },
    { left: right, top: below },
    { left, top: below }
  ];

  const fitsX = (position: ReadoutPosition) => position.left >= EDGE_PX && position.left + width <= canvas.width - EDGE_PX;
  const fitsY = (position: ReadoutPosition) => position.top >= EDGE_PX && position.top + height <= canvas.height - EDGE_PX;
  const isClear = (position: ReadoutPosition) => !avoid.some(box => crosses(boxOf(position, card), box));

  const corner = candidates.find(position => fitsX(position) && fitsY(position) && isClear(position));
  if (corner) return corner;

  const clampX = (value: number) => clamp(value, EDGE_PX, Math.max(EDGE_PX, canvas.width - EDGE_PX - width));
  const vertical = candidates.filter(fitsY).map(position => ({ left: clampX(position.left), top: position.top }));
  const shifted = vertical.find(isClear) ?? vertical[0];
  if (shifted) return shifted;

  return { left: clampX(right), top: clamp(above, EDGE_PX, Math.max(EDGE_PX, canvas.height - EDGE_PX - height)) };
}

function boxOf(position: ReadoutPosition, card: Size): Box {
  return { left: position.left, top: position.top, right: position.left + card.width, bottom: position.top + card.height };
}

/** Cruce estricto: compartir un borde no es taparse. */
function crosses(a: Box, b: Box): boolean {
  return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}
