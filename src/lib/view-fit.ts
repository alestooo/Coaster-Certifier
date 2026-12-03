/**
 * Cuándo la cámara tiene que volver a encuadrar después de editar el
 * trazado o al previsualizar una corrección: solo si lo que importa ya no
 * entra en la parte visible de la vista actual.
 */
import { areaBounds, type WorldBounds } from "./track-hit";
import { fitBounds, type CameraView } from "../ui/renderer/camera.js";
import { liftPath } from "../ui/renderer/lift.js";
import type { AreaId } from "./audit";
import type { Track } from "./types";

/** Lo que hace falta de la cámara: su tamaño y la proyección metros → píxeles. */
interface Projection {
  width: number;
  height: number;
  toX: (x: number) => number;
  toY: (y: number) => number;
}

/** Margen (px) que el trazado debe guardar con los bordes para no pedir un encuadre nuevo. */
export const REFRAME_MARGIN_PX = 8;

/** Una vista de la cámara del lienzo, para volver a ella (el recorrido guiado la guarda al empezar). */
export interface ViewSnapshot {
  view: CameraView;
  /** El encuadre vino de enfocar una selección: al deseleccionar se vuelve al ajuste. */
  zoomedForSelection: boolean;
  /** La vista se conservó al soltar una manija desde el encuadre completo: si el trazado deja de entrar, se encuadra. */
  keptFromFit: boolean;
}

/** Un centro pedido fuera del trazado vuelve a su borde más cercano (el encuadre completo y el seguimiento no tienen centro). */
export function clampCenter(view: CameraView, bounds: WorldBounds): CameraView {
  if (view.mode !== "fit" || view.centerX === undefined || view.centerY === undefined) return view;

  return {
    ...view,
    centerX: Math.min(bounds.maxX, Math.max(bounds.minX, view.centerX)),
    centerY: Math.min(bounds.maxY, Math.max(bounds.minY, view.centerY))
  };
}

/**
 * Verdadero si `bounds` (m) se sale de la vista, o queda a menos de `margin`
 * px de un borde. `inset` es lo que tapa abajo la hoja del panel (teléfono).
 */
export function needsReframe(bounds: WorldBounds, camera: Projection, margin = REFRAME_MARGIN_PX, inset = 0): boolean {
  const left = camera.toX(bounds.minX);
  const right = camera.toX(bounds.maxX);
  const top = camera.toY(bounds.maxY);
  const bottom = camera.toY(bounds.minY);

  return left < margin || right > camera.width - margin || top < margin || bottom > camera.height - inset - margin;
}

function union(a: WorldBounds, b: WorldBounds | null): WorldBounds {
  if (!b) return a;
  return { minX: Math.min(a.minX, b.minX), maxX: Math.max(a.maxX, b.maxX), minY: Math.min(a.minY, b.minY), maxY: Math.max(a.maxY, b.maxY) };
}

/**
 * Lo que tiene que verse con una vista previa: la parte del problema en la
 * pista y en la corregida; sin problema (el optimizador), las dos pistas
 * enteras. Sin nada que mostrar, null.
 */
export function previewBounds(live: Track, ghost: Track | null, area: AreaId | null): WorldBounds | null {
  if (area) {
    const own = areaBounds(live, area);
    const fixed = ghost ? areaBounds(ghost, area) : null;
    return own ? union(own, fixed) : fixed;
  }

  if (!ghost) return null;
  return union(fitBounds(live, liftPath(live)), fitBounds(ghost, liftPath(ghost)));
}

/**
 * Si la hoja del teléfono aparece o cambia de alto, una selección enfocada se
 * vuelve a encuadrar por encima de ella; nunca en pleno arrastre de una
 * manija (la animación correría la pista bajo el dedo).
 */
export function refocusesOnSheet(state: { zoomedForSelection: boolean; hasSelection: boolean; dragging: boolean }): boolean {
  return state.zoomedForSelection && state.hasSelection && !state.dragging;
}

/** Qué hace la vista cuando la hoja del teléfono aparece, cambia de alto o se cierra. */
export type SheetFit = "frame" | "restore" | null;

/**
 * Sin una selección ni un problema enfocados, la vista completa se encuadra en
 * lo que deja la hoja, y vuelve a la vista completa al cerrarla. Si la persona
 * movió la vista (ya no es la completa ni la encuadrada para la hoja), no se toca.
 */
export function sheetFitAction(state: { covered: number; wholeView: boolean; framedForSheet: boolean; focused: boolean; dragging: boolean }): SheetFit {
  if (state.focused || state.dragging) return null;
  if (state.covered > 0) return state.wholeView || state.framedForSheet ? "frame" : null;
  return state.framedForSheet ? "restore" : null;
}
