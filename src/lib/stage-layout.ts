import { MediaQuery } from "svelte/reactivity";

/**
 * Dónde van el zoom y el (?) sobre el lienzo. En el teléfono (hasta 700 px,
 * donde la reproducción ocupa todo el ancho) van en columna debajo de «Vista»
 * si entran: sin la hoja de un panel abierta y con el lienzo alto (las
 * gráficas abiertas o el teléfono acostado lo achican). Si no, en la fila de
 * abajo. Las medidas son las del CSS (`StageControls`, `ZoomControls`).
 */
const CANVAS_INSET_PX = 12;
/** `--canvas-control`: «Vista», el (?) y el ancho de la columna. */
const CONTROL_PX = 42;
/** `--space-2`: entre controles. */
const GAP_PX = 8;
/** El zoom en vertical: cuatro botones de 32 px, separador, relleno y borde. */
const ZOOM_COLUMN_PX = 151;
/** La barra de reproducción. */
const PLAYBACK_PX = 48;

/** El mismo corte que el CSS del teléfono. */
export const PHONE_QUERY = "(max-width: 700px)";
/** Lo que ocupa la columna desde el borde derecho, con su aire: el medidor de fuerza g se corre eso. */
export const COLUMN_CLEAR_PX = CANVAS_INSET_PX + CONTROL_PX + GAP_PX;
/** Alto mínimo del lienzo para la columna: «Vista», el zoom, el (?) y, debajo, la reproducción. */
export const COLUMN_MIN_STAGE_PX =
  CANVAS_INSET_PX + CONTROL_PX + GAP_PX + ZOOM_COLUMN_PX + GAP_PX + CONTROL_PX + GAP_PX + PLAYBACK_PX + CANVAS_INSET_PX;

export interface StageRoom {
  phone: boolean;
  /** Alto del lienzo (px). */
  stageHeight: number;
  /** Lo que tapa la hoja del panel (px; 0 sin hoja). */
  sheetCover: number;
}

export function controlsInColumn({ phone, stageHeight, sheetCover }: StageRoom): boolean {
  return phone && sheetCover === 0 && stageHeight >= COLUMN_MIN_STAGE_PX;
}

/** La decisión en vivo: sigue el ancho de la ventana y el lugar que deja el lienzo. */
export class ControlsLayout {
  readonly #phone = new MediaQuery(PHONE_QUERY);
  readonly #room: () => Omit<StageRoom, "phone">;

  constructor(room: () => Omit<StageRoom, "phone">) {
    this.#room = room;
  }

  get column(): boolean {
    return controlsInColumn({ phone: this.#phone.current, ...this.#room() });
  }

  /** Lo que el medidor de fuerza g deja libre a su derecha (undefined: lo de siempre). */
  get gaugeRightClear(): number | undefined {
    return this.column ? COLUMN_CLEAR_PX : undefined;
  }
}
