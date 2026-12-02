/**
 * Reproductor del recorrido auditado.
 *
 * No simula: recorre el historial que ya calculó la auditoría, como un
 * video. El cabezal es un instante (s) que avanza con el reloj real por la
 * velocidad elegida; el estado que se muestra se interpola en ese instante
 * (`stateAt`). Sin recorrido auditado del diseño vigente no hay nada que
 * reproducir.
 */
import { stateAt } from "./playback-state";
import type { SimulationState, Track } from "./types";

/** Multiplicadores de velocidad de reproducción disponibles. */
export const PLAYBACK_SPEEDS = [0.25, 0.5, 1, 2, 4] as const;

export type PlaybackSpeed = (typeof PLAYBACK_SPEEDS)[number];

/** Tiempo real máximo que avanza un cuadro (s): una pestaña en segundo plano no salta al final. */
export const MAX_FRAME_S = 0.05;

/** Lo que se reproduce: el historial auditado y el trazado donde ubicar al tren. */
export interface PlaybackSource {
  history: readonly SimulationState[];
  track: Track;
}

export class Playback {
  /** Instante del cabezal (s). */
  time = $state(0);
  playing = $state(false);
  speed = $state<PlaybackSpeed>(1);
  /** Veces que el cabezal llegó al final desde antes (para avisar al terminar). */
  endings = $state(0);

  readonly #source: () => PlaybackSource | null;

  /** Recorrido a reproducir, o null si no hay (sin historial cuenta como sin recorrido). */
  #current = $derived.by(() => {
    const source = this.#source();
    return source && source.history.length > 0 ? source : null;
  });

  constructor(source: () => PlaybackSource | null) {
    this.#source = source;
  }

  get ready(): boolean {
    return this.#current !== null;
  }

  /** Duración del recorrido: el tiempo de la última muestra (s). */
  get duration(): number {
    return this.#current?.history.at(-1)?.time ?? 0;
  }

  get atEnd(): boolean {
    return this.ready && this.time >= this.duration;
  }

  /** Estado en el cabezal, o null sin recorrido. */
  viewState = $derived.by((): SimulationState | null => {
    const source = this.#current;
    return source ? stateAt(source.history, source.track, this.time) : null;
  });

  /** Reproduce desde el cabezal; si está al final, desde A («Repetir»). */
  play(): void {
    if (!this.ready) return;
    if (this.atEnd) this.time = 0;
    this.playing = true;
  }

  pause(): void {
    this.playing = false;
  }

  toggle(): void {
    if (this.playing) this.pause();
    else this.play();
  }

  /** Lleva el cabezal a `time` (acotado al recorrido) sin cambiar si se reproduce. */
  seek(time: number): void {
    this.#moveTo(time);
  }

  /** Vuelve a A sin cambiar si se reproduce. */
  toStart(): void {
    this.time = 0;
  }

  /** Va al final y pausa. */
  toEnd(): void {
    this.#moveTo(this.duration);
    this.playing = false;
  }

  /** Avanza el cabezal por el tiempo real transcurrido (s) en un cuadro. */
  tick(elapsed: number): void {
    if (!this.playing || !this.ready) return;
    this.#moveTo(this.time + Math.min(elapsed, MAX_FRAME_S) * this.speed);
  }

  /** A y en pausa (el diseño cambió). */
  reset(): void {
    this.time = 0;
    this.playing = false;
  }

  /** Mueve el cabezal; al llegar al final desde antes, pausa y cuenta un final. */
  #moveTo(time: number): void {
    const duration = this.duration;
    const next = Math.min(Math.max(0, Number.isFinite(time) ? time : 0), duration);
    const arriving = next >= duration && this.time < duration;

    this.time = next;
    if (next < duration) return;

    this.playing = false;
    if (arriving) this.endings += 1;
  }
}
