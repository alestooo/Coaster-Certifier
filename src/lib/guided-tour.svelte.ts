/**
 * El recorrido guiado sobre el taller: al empezar guarda cómo estaba y deja la
 * escena limpia, en cada paso arma la escena que el paso declara y al cerrar
 * lo deja como estaba. El taller hace los cambios (`TourHost`); acá se decide
 * cuáles y en qué orden.
 */

import { markTourSeen, sceneState, type TourSnapshot, type TourStep, type WorkshopScene } from "./tour";
import type { ViewSnapshot } from "./view-fit";

export interface TourHost {
  /** Lo que el recorrido guarda: panel, selección, gráficas e instante. */
  current(): Omit<TourSnapshot, "view">;
  hasIssue(): boolean;
  /** Cierra el problema abierto y su vista previa (no se restauran). */
  closeIssue(): void;
  arrange(scene: WorkshopScene): void;
  track(): readonly { type: string }[];
  pause(): void;
  toStart(): void;
  seek(time: number): void;
  viewSnapshot(): ViewSnapshot;
  fitView(): void;
  restoreView(snapshot: ViewSnapshot): void;
  /** Espera a que la escena esté en pantalla (el recorrido mide después). */
  settle?(): Promise<void>;
}

export class GuidedTour {
  touring = $state(false);
  #host: TourHost;
  #snapshot: TourSnapshot | null = null;

  constructor(host: TourHost) {
    this.#host = host;
  }

  /** Escena limpia: sin problema ni vista previa, sin panel ni selección, en pausa en A y con la pista encuadrada. */
  start(): void {
    if (this.touring) return;
    const host = this.#host;
    if (host.hasIssue()) host.closeIssue();
    const before = { ...host.current(), view: host.viewSnapshot() };
    this.#snapshot = before;
    host.arrange({ panel: null, selectedArea: null, selectedElement: null, chartsOpen: before.chartsOpen, viewHeld: false });
    host.pause();
    host.toStart();
    host.fitView();
    this.touring = true;
  }

  /** Arma la escena del paso y espera a que esté en pantalla. */
  async show(step: TourStep): Promise<void> {
    if (!this.#snapshot) return;
    this.#host.arrange(sceneState(step.scene, this.#snapshot, this.#host.track()));
    await this.#host.settle?.();
  }

  /** Se terminó o se cerró: queda visto y el taller vuelve a como estaba. */
  close(): void {
    markTourSeen();
    this.touring = false;
    const before = this.#snapshot;
    this.#snapshot = null;
    if (!before) return;
    const { time, view, ...scene } = before;
    this.#host.arrange({ ...scene, viewHeld: false });
    this.#host.seek(time);
    this.#host.restoreView(view);
  }
}
