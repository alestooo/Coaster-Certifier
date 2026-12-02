/**
 * Recorrido guiado de la primera visita: los pasos (qué se resalta y qué se
 * dice), dónde va la tarjeta y si ya se vio. Cada destino es un elemento con
 * `data-tour="<destino>"`.
 */

export interface TourStep {
  id: string;
  /** Valor de `data-tour` del elemento que se resalta. */
  target: string;
  title: string;
  text: string;
}

export const TOUR_STEPS: readonly TourStep[] = Object.freeze([
  {
    id: "pista",
    target: "track",
    title: "La pista",
    text: "Arrastrá los círculos para cambiar la forma, a escala real. A es la cima de la subida; E y F, la zona de frenado. Cada punto tiene su letra o su número (P2…), y «Puntos» explica qué es cada uno."
  },
  {
    id: "puntos",
    target: "track",
    title: "Agregar y quitar",
    text: "Doble clic en la vía agrega un punto. Tocá un punto para abrir su menú: agregar a su lado un punto, una colina, un lanzador o frenos de ajuste, poner un loop o borrarlo. Ctrl+Z deshace."
  },
  {
    id: "reproducir",
    target: "playback",
    title: "Reproducir y medir",
    text: "Reproducí el recorrido desde A, a la velocidad que quieras. Abajo, la telemetría muestra la rapidez, la fuerza g y la energía en cada instante, con siete gráficas."
  },
  {
    id: "dictamen",
    target: "verdict",
    title: "Dictamen en vivo",
    text: "Cada cambio se simula al instante: aprobado o rechazado. Si algo falla, un pin sobre la pista dice dónde y ofrece correcciones verificadas, y el informe se descarga desde acá."
  },
  {
    id: "optimizar",
    target: "verdict",
    title: "Optimizar",
    text: "Desde el dictamen, «Optimizar» busca la menor fuerza g, el mayor margen, la menor altura o el menor largo cambiando solo los valores que elijas, y dice qué limita la mejora."
  },
  {
    id: "estimacion",
    target: "estimate",
    title: "Estimación",
    text: "Tiempos de la vuelta, pasajeros por hora, energía de la subida y del frenado, y la estructura: columnas, altura y huella."
  },
  {
    id: "pasajeros",
    target: "passengers",
    title: "Pasajeros y carros",
    text: "Elegí los pasajeros y cuántos carros lleva el tren: cada carro siente su propia fuerza g. Este recorrido se vuelve a abrir desde la Guía (el libro de la barra)."
  }
]);

export const TOUR_STORAGE_KEY = "coaster-certifier:recorrido-visto";

type Storage = Pick<globalThis.Storage, "getItem" | "setItem">;

/** El almacenamiento del navegador, o null si no hay (o está bloqueado). */
function browserStorage(): Storage | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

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
