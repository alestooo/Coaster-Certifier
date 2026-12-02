/**
 * Dónde va el menú vertical del elemento elegido (px del lienzo).
 *
 * Nunca tapa la caja que ocupa el elemento (el punto, su loop y sus
 * manijas). Se prueban, en este orden:
 * - a la derecha;
 * - a la izquierda;
 * - arriba de la caja;
 * - debajo.
 * Gana el primero que entra en el lienzo sin tapar manijas de otros
 * elementos; si todos tapan alguna, el que tapa menos. A los costados queda
 * centrado en el punto. `x` e `y` son la esquina de arriba a la izquierda.
 */

export interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export interface Size {
  width: number;
  height: number;
}

export type MenuSide = "right" | "left" | "above" | "below";

interface Placement {
  x: number;
  y: number;
  side: MenuSide;
}

/** Margen con los bordes del lienzo y separación con el elemento (px). */
export const EDGE_MARGIN_PX = 8;
export const MENU_GAP_PX = 14;

/** `value` dentro de [min, max]; si no hay lugar, en `min`. */
const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

const overlaps = (a: Box, b: Box) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

export function menuPlacement(box: Box, pointY: number, menu: Size, canvas: Size, obstacles: readonly Box[] = []): Placement {
  const sideY = clamp(pointY - menu.height / 2, EDGE_MARGIN_PX, canvas.height - EDGE_MARGIN_PX - menu.height);
  const centeredX = clamp((box.left + box.right) / 2 - menu.width / 2, EDGE_MARGIN_PX, canvas.width - EDGE_MARGIN_PX - menu.width);

  const candidates: Placement[] = [
    { x: box.right + MENU_GAP_PX, y: sideY, side: "right" },
    { x: box.left - MENU_GAP_PX - menu.width, y: sideY, side: "left" },
    { x: centeredX, y: box.top - MENU_GAP_PX - menu.height, side: "above" },
    { x: centeredX, y: box.bottom + MENU_GAP_PX, side: "below" }
  ];

  const fits = (at: Placement) =>
    at.x >= EDGE_MARGIN_PX && at.x + menu.width <= canvas.width - EDGE_MARGIN_PX && at.y >= EDGE_MARGIN_PX && at.y + menu.height <= canvas.height - EDGE_MARGIN_PX;
  const covered = (at: Placement) => {
    const area = { left: at.x, top: at.y, right: at.x + menu.width, bottom: at.y + menu.height };
    return obstacles.filter(obstacle => overlaps(area, obstacle)).length;
  };

  const fitting = candidates.filter(fits);
  if (fitting.length) {
    // El primero que no tapa nada; si no hay, el que tapa menos (a igual cantidad, el de mayor preferencia).
    return fitting.reduce((best, at) => (covered(at) < covered(best) ? at : best));
  }

  // Último recurso (elemento enorme con zoom): arriba o abajo, del lado con más lugar, sin salir del lienzo.
  return box.top > canvas.height - box.bottom
    ? { x: centeredX, y: EDGE_MARGIN_PX, side: "above" }
    : { x: centeredX, y: canvas.height - EDGE_MARGIN_PX - menu.height, side: "below" };
}
