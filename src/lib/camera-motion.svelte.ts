import type { Camera, CameraView } from "../ui/renderer/camera.js";
import type { ViewSnapshot } from "./view-fit";
import type { Pose } from "./camera-gestures";

/** El encuadre completo del trazado. */
export const FIT_VIEW: CameraView = { mode: "fit", zoom: 1 };
/** Lo que tarda la cámara en llegar a una vista pedida (ms). */
export const CAMERA_ANIMATION_MS = 320;

/** Pose (zoom y centro en metros) que muestra hoy la cámara. */
export function poseOf(source: Camera): Pose {
  return { zoom: source.scale / source.fitScale, centerX: source.fromX(source.width / 2), centerY: source.fromY(source.height / 2) };
}

/** Si la proyección cambió lo bastante como para volver a ubicar lo que se dibuja sobre el lienzo. */
export function projectionChanged(next: Camera, previous: Camera | null): boolean {
  if (!previous) return true;
  return (
    next.width !== previous.width ||
    next.height !== previous.height ||
    Math.abs(next.scale - previous.scale) > 1e-6 ||
    Math.abs(next.toX(0) - previous.toX(0)) > 0.05 ||
    Math.abs(next.toY(0) - previous.toY(0)) > 0.05
  );
}

/** Pose intermedia: sale rápido y frena al llegar; el zoom avanza en proporción (no en diferencia). */
function poseBetween(from: Pose, to: Pose, progress: number): CameraView {
  const eased = 1 - (1 - progress) ** 3;
  return {
    mode: "fit",
    zoom: from.zoom * (to.zoom / from.zoom) ** eased,
    centerX: from.centerX + (to.centerX - from.centerX) * eased,
    centerY: from.centerY + (to.centerY - from.centerY) * eased
  };
}

/**
 * La cámara del lienzo: la vista pedida, el viaje animado hacia otra y lo
 * que recuerda de cómo se llegó a ella (para volver al encuadre completo
 * cuando corresponde). El lienzo la dibuja; los gestos la cambian.
 */
export class CameraMotion {
  view = $state.raw<CameraView>(FIT_VIEW);
  animating = $state(false);
  /** El encuadre actual viene de enfocar una selección: al deseleccionar se vuelve al ajuste. */
  zoomedForSelection = false;
  /**
   * La vista quedó conservada al soltar una manija desde el encuadre completo:
   * si después el lienzo cambia de tamaño (se abre un panel) y el trazado ya
   * no entra, se vuelve a encuadrar. Cualquier otro cambio de vista lo apaga.
   */
  keptFromFit = false;
  /** El destino se resuelve en cada cuadro: si la pista cambia en el medio, se llega a su encuadre sin saltar. */
  #animation: { from: Pose; target: CameraView; start: number } | null = null;
  readonly #reducedMotion: boolean;

  constructor(reducedMotion = false) {
    this.#reducedMotion = reducedMotion;
  }

  /** Adónde va la cámara: el destino de la animación en curso o la vista actual. */
  get target(): CameraView {
    return this.#animation?.target ?? this.view;
  }

  /** Hay una animación en curso. */
  get moving(): boolean {
    return this.#animation !== null;
  }

  /** Viaja a `target` desde la pose `from` (sin pose o con movimiento reducido, salta). */
  animateTo(target: CameraView, from: Pose | null, now: number): void {
    this.keptFromFit = false;
    if (!from || this.#reducedMotion) {
      this.cancel();
      this.view = target;
      return;
    }

    this.#animation = { from, target, start: now };
    this.animating = true;
  }

  /** Avanza la animación al instante `now`; `poseFor` resuelve el destino con el lienzo de hoy. */
  step(now: number, poseFor: (view: CameraView) => Pose): void {
    const animation = this.#animation;
    if (!animation) return;

    const progress = Math.min(1, (now - animation.start) / CAMERA_ANIMATION_MS);
    if (progress >= 1) {
      this.cancel();
      this.view = animation.target;
      return;
    }

    this.view = poseBetween(animation.from, poseFor(animation.target), progress);
  }

  cancel(): void {
    this.#animation = null;
    this.animating = false;
  }

  /** La vista para volver a ella (el recorrido guiado la guarda al empezar). */
  snapshot(): ViewSnapshot {
    return { view: this.target, zoomedForSelection: this.zoomedForSelection, keptFromFit: this.keptFromFit };
  }

  /** Vuelve a una vista guardada, sin animación y con lo que recordaba. */
  restore(snapshot: ViewSnapshot): void {
    this.cancel();
    this.zoomedForSelection = snapshot.zoomedForSelection;
    this.keptFromFit = snapshot.keptFromFit;
    this.view = snapshot.view;
  }
}
