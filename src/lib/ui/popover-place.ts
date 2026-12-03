/** Alto máximo de una lista desplegable (px). */
export const LIST_MAX_HEIGHT_PX = 280;
/** Separación entre el disparador y el panel (px). */
const GAP_PX = 4;

/** Margen mínimo entre un panel y el borde de la ventana (px). */
const EDGE_PX = 8;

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
