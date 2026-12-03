/**
 * Recorrido guiado de la primera visita: los pasos (qué se resalta y qué se
 * dice), dónde va la tarjeta y si ya se vio. Cada destino es un elemento con
 * `data-tour="<destino>"`.
 */

import { browserStorage, type KeyValueStorage } from "./browser-storage";
import type { AreaId } from "./audit";
import type { ViewSnapshot } from "./view-fit";
import type { PanelMode } from "../components/workshop/panel";

/** Paneles laterales que un paso puede abrir. */
export type TourPanel = "verdict" | "optimize" | "estimate" | "passengers";

/**
 * Lo que un paso arma antes de resaltar. Lo que no nombra queda como en la
 * escena limpia: sin panel ni selección, la Vista cerrada y las gráficas como
 * estaban antes del recorrido.
 */
export interface TourScene {
  panel?: TourPanel;
  /** Elegir un punto de la pista: se ven su menú y su panel. */
  selectPoint?: boolean;
  /** Abrir el panel Vista. */
  view?: boolean;
  /** Abrir el panel de gráficas. */
  charts?: boolean;
}

export interface TourStep {
  id: string;
  /** Valores de `data-tour` de lo que se resalta (cada uno con su hueco). */
  targets: readonly string[];
  title: string;
  text: string;
  scene: TourScene;
}

const step = (id: string, targets: readonly string[], title: string, text: string, scene: TourScene = {}): TourStep =>
  Object.freeze({ id, targets: Object.freeze([...targets]), title, text, scene: Object.freeze({ ...scene }) });

export const TOUR_STEPS: readonly TourStep[] = Object.freeze([
  step("pista", ["track"], "La pista", "Arrastrá los puntos para cambiar la forma, a escala real. A es la cima de la subida; E y F, la zona de frenado."),
  step(
    "editar",
    ["element-menu", "side-panel"],
    "Editar",
    "Tocá un punto para editarlo: su menú agrega a su lado un punto, una colina, un lanzador o frenos, pone un loop o lo borra, y el panel muestra sus valores. Doble clic en la vía agrega un punto.",
    { selectPoint: true }
  ),
  step("reproducir", ["playback"], "Reproducir", "Reproducí el recorrido desde cualquier instante y a la velocidad que quieras. El espacio pausa y sigue."),
  step(
    "vista",
    // El botón también: así se ve dónde volver a abrirla.
    ["view-button", "view"],
    "Vista",
    "Prendé o apagá lo que se dibuja sobre la pista: la franja de fuerza g, las flechas de fuerzas, la estela. Al pie, qué es cada letra.",
    { view: true }
  ),
  step(
    "graficas",
    ["charts"],
    "Gráficas",
    "Ocho gráficas del recorrido con el cabezal de la reproducción. Ampliá una, armá la tuya con dos magnitudes o descargalas.",
    { charts: true }
  ),
  step(
    "dictamen",
    ["verdict", "side-panel"],
    "Dictamen y correcciones",
    "Cada cambio se simula al instante. Si algo falla, un pin en la pista dice dónde y ofrece correcciones verificadas. El informe se descarga desde acá.",
    { panel: "verdict" }
  ),
  step(
    "optimizar",
    ["side-panel"],
    "Optimizar",
    "Busca la menor fuerza g, el mayor margen, la menor altura o el menor largo cambiando solo los valores que elijas.",
    { panel: "optimize" }
  ),
  step(
    "estimacion",
    ["estimate", "side-panel"],
    "Estimación",
    "Tiempos de la vuelta, pasajeros por hora, energía de la subida y del frenado, y la estructura.",
    { panel: "estimate" }
  ),
  step(
    "pasajeros",
    ["passengers", "side-panel"],
    "Pasajeros y carros",
    "Elegí quiénes viajan y cuántos carros lleva el tren: cada carro siente su propia fuerza g.",
    { panel: "passengers" }
  ),
  step("ayuda", ["help"], "Ayuda", "La guía, este recorrido, los atajos y los créditos están acá.")
]);

export const TOUR_STORAGE_KEY = "coaster-certifier:recorrido-visto";

type Storage = KeyValueStorage;

/** Si el recorrido ya se vio; sin almacenamiento, no (se vuelve a mostrar). */
export function tourSeen(storage: Storage | null = browserStorage()): boolean {
  try {
    return storage?.getItem(TOUR_STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

/** Recuerda que ya se vio; si no se puede guardar, no pasa nada. */
export function markTourSeen(storage: Storage | null = browserStorage()): void {
  try {
    storage?.setItem(TOUR_STORAGE_KEY, "1");
  } catch {
    // Almacenamiento bloqueado: el recorrido volverá a aparecer, y se puede saltar.
  }
}

export interface Rect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export interface Size {
  width: number;
  height: number;
}

/** Separación entre lo resaltado y la tarjeta, y margen con los bordes de la pantalla (px). */
export const CARD_GAP_PX = 14;
export const VIEWPORT_MARGIN_PX = 12;

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

/**
 * Esquina de arriba a la izquierda de la tarjeta. En orden de preferencia:
 * - debajo de lo resaltado;
 * - arriba;
 * - adentro, abajo y centrada, si lo resaltado ocupa casi toda la pantalla (la pista).
 * Sin destino, va al centro.
 */
export function cardPlacement(target: Rect | null, card: Size, viewport: Size): { x: number; y: number } {
  if (!target) return { x: (viewport.width - card.width) / 2, y: (viewport.height - card.height) / 2 };

  const center = (target.left + target.right) / 2;
  const x = clamp(center - card.width / 2, VIEWPORT_MARGIN_PX, viewport.width - VIEWPORT_MARGIN_PX - card.width);
  const below = target.bottom + CARD_GAP_PX;
  if (below + card.height <= viewport.height - VIEWPORT_MARGIN_PX) return { x, y: below };

  const above = target.top - CARD_GAP_PX - card.height;
  if (above >= VIEWPORT_MARGIN_PX) return { x, y: above };

  // Lo resaltado es casi toda la pantalla: la tarjeta va adentro, sobre su borde de abajo.
  const inside = clamp(target.bottom - CARD_GAP_PX - card.height, VIEWPORT_MARGIN_PX, viewport.height - VIEWPORT_MARGIN_PX - card.height);
  return { x, y: inside };
}

/** La caja que contiene a todas; sin ninguna, nada. */
export function unionRect(rects: readonly Rect[]): Rect | null {
  if (rects.length === 0) return null;
  return rects.reduce((union, rect) => ({
    left: Math.min(union.left, rect.left),
    top: Math.min(union.top, rect.top),
    right: Math.max(union.right, rect.right),
    bottom: Math.max(union.bottom, rect.bottom)
  }));
}

const overlaps = (a: Rect, b: Rect) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

/** Afuera de `target`: debajo, arriba, a la izquierda o a la derecha; si no entra en ningún lado, nada. */
function outside(target: Rect, card: Size, viewport: Size): { x: number; y: number } | null {
  const maxX = viewport.width - VIEWPORT_MARGIN_PX - card.width;
  const maxY = viewport.height - VIEWPORT_MARGIN_PX - card.height;
  const centerX = clamp((target.left + target.right) / 2 - card.width / 2, VIEWPORT_MARGIN_PX, maxX);
  const alignedY = clamp(target.top, VIEWPORT_MARGIN_PX, maxY);

  const below = target.bottom + CARD_GAP_PX;
  if (below <= maxY) return { x: centerX, y: below };
  const above = target.top - CARD_GAP_PX - card.height;
  if (above >= VIEWPORT_MARGIN_PX) return { x: centerX, y: above };
  const left = target.left - CARD_GAP_PX - card.width;
  if (left >= VIEWPORT_MARGIN_PX) return { x: left, y: alignedY };
  const right = target.right + CARD_GAP_PX;
  if (right <= maxX) return { x: right, y: alignedY };
  return null;
}

/**
 * Esquina de la tarjeta con los destinos resaltados (uno o varios). En orden:
 * - afuera de la unión de todos;
 * - afuera de cada uno, del último al primero, sin tapar a ninguno (en el
 *   teléfono, arriba de la hoja);
 * - como `cardPlacement` con la unión (adentro, abajo y centrada).
 */
export function placeCard(targets: readonly Rect[], card: Size, viewport: Size): { x: number; y: number } {
  const union = unionRect(targets);
  if (!union) return cardPlacement(null, card, viewport);

  const free = (at: { x: number; y: number }) => {
    const box = { left: at.x, top: at.y, right: at.x + card.width, bottom: at.y + card.height };
    return targets.every(target => !overlaps(box, target));
  };
  for (const candidate of [union, ...[...targets].reverse()]) {
    const at = outside(candidate, card, viewport);
    if (at && free(at)) return at;
  }
  return cardPlacement(union, card, viewport);
}

/** El elemento que elige el paso «Editar»: el primer punto; sin puntos, el primero que no sea el inicio (una colina o el final). */
export function firstEditableIndex(track: readonly { type: string }[]): number | null {
  const point = track.findIndex(element => element.type === "point");
  if (point >= 0) return point;
  const other = track.findIndex(element => element.type !== "start");
  return other >= 0 ? other : null;
}

/** Lo que el recorrido maneja del taller: el panel, la parte o el punto elegidos, las gráficas y la Vista. */
export interface WorkshopScene {
  panel: PanelMode | null;
  selectedArea: AreaId | null;
  selectedElement: number | null;
  chartsOpen: boolean;
  /** La Vista abierta y fija. */
  viewHeld: boolean;
}

/** El taller antes del recorrido, para dejarlo igual al cerrar (un problema abierto no se guarda: se cierra). */
export interface TourSnapshot extends Omit<WorkshopScene, "viewHeld"> {
  time: number;
  view: ViewSnapshot;
}

/**
 * El estado del taller para la escena de un paso. Lo que la escena no nombra
 * queda como en la escena limpia (sin panel ni selección, la Vista cerrada) y
 * las gráficas, como estaban antes del recorrido.
 */
export function sceneState(scene: TourScene, before: Pick<TourSnapshot, "chartsOpen">, track: readonly { type: string }[]): WorkshopScene {
  const chosen = scene.selectPoint ? firstEditableIndex(track) : null;
  return {
    panel: chosen !== null ? "selection" : (scene.panel ?? null),
    selectedArea: null,
    selectedElement: chosen,
    chartsOpen: scene.charts ? true : before.chartsOpen,
    viewHeld: scene.view === true
  };
}
