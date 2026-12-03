/** Alto máximo de una lista desplegable (px). */
export const LIST_MAX_HEIGHT_PX = 280;
/** Separación entre el disparador y la lista (px). */
const GAP_PX = 4;

export interface PopoverPlace {
  top: number;
  left: number;
  minWidth: number;
  /** La lista abre hacia arriba (su borde inferior queda en `top`). */
  flip: boolean;
}

/** Dónde abrir una lista bajo su disparador; hacia arriba si abajo no entra y arriba sí. */
export function placeBelow(rect: Pick<DOMRect, "top" | "bottom" | "left" | "width">, viewportHeight: number): PopoverPlace {
  const flip = rect.bottom + LIST_MAX_HEIGHT_PX > viewportHeight && rect.top > LIST_MAX_HEIGHT_PX;
  return { top: flip ? rect.top - GAP_PX : rect.bottom + GAP_PX, left: rect.left, minWidth: rect.width, flip };
}

/** Margen mínimo entre una lista y el borde de la ventana (px). */
const EDGE_PX = 8;

/**
 * Borde izquierdo de una lista ya medida: alineada al disparador por la
 * izquierda; si así se sale por la derecha, alineada por la derecha; nunca
 * fuera de la ventana por la izquierda.
 */
export function fitLeft(rect: Pick<DOMRect, "left" | "width">, listWidth: number, viewportWidth: number): number {
  if (rect.left + listWidth <= viewportWidth - EDGE_PX) return rect.left;
  return Math.max(EDGE_PX, rect.left + rect.width - listWidth);
}

export type PopoverSide = "below" | "above";
export type PopoverAlign = "start" | "end";

export interface PopoverPlacement {
  top: number;
  left: number;
  side: PopoverSide;
  /** Alto disponible del lado elegido: si el panel es más alto, se desplaza por dentro. */
  maxHeight: number;
}

/**
 * Dónde abrir un panel anclado a su disparador, ya medido: del lado
 * preferido si entra, si no del otro, y si no entra de ningún lado, del que
 * tenga más lugar. Alineado al borde elegido del disparador y siempre dentro
 * de la ventana.
 */
export function placePopover(
  anchor: Pick<DOMRect, "top" | "bottom" | "left" | "right">,
  panel: { width: number; height: number },
  viewport: { width: number; height: number },
  options: { side?: PopoverSide; align?: PopoverAlign } = {}
): PopoverPlacement {
  const preferred = options.side ?? "below";
  const room: Record<PopoverSide, number> = {
    below: viewport.height - anchor.bottom - GAP_PX - EDGE_PX,
    above: anchor.top - GAP_PX - EDGE_PX
  };
  const other: PopoverSide = preferred === "below" ? "above" : "below";
  const side = panel.height <= room[preferred] ? preferred : panel.height <= room[other] ? other : room[preferred] >= room[other] ? preferred : other;
  const maxHeight = Math.max(0, room[side]);
  const top = side === "below" ? anchor.bottom + GAP_PX : anchor.top - GAP_PX - Math.min(panel.height, maxHeight);

  return { top, left: alignedLeft(anchor, panel.width, viewport.width, options.align ?? "start"), side, maxHeight };
}

/** Borde izquierdo alineado al disparador; si así se sale, alineado al otro borde; nunca fuera de la ventana. */
function alignedLeft(anchor: Pick<DOMRect, "left" | "right">, width: number, viewportWidth: number, align: PopoverAlign): number {
  const fromStart = anchor.left;
  const fromEnd = anchor.right - width;
  const left =
    align === "start"
      ? fromStart + width > viewportWidth - EDGE_PX
        ? fromEnd
        : fromStart
      : fromEnd < EDGE_PX
        ? fromStart
        : fromEnd;

  return Math.min(Math.max(left, EDGE_PX), Math.max(EDGE_PX, viewportWidth - EDGE_PX - width));
}
