/**
 * Optimización del diseño en segundo plano (Worker, o el hilo principal si
 * no hay): estado, progreso y resultado para el panel «Optimizar».
 *
 * Vive con el taller, no con el panel: cerrar el panel no tira una búsqueda
 * en el Worker, y los últimos resultados quedan guardados por sus entradas
 * (diseño, objetivo, valores y rangos). Lo que se muestra (`status`,
 * `progress`, `result`, `error`) es siempre lo de las entradas elegidas.
 */
import { optimizeDesign } from "../physics/index.js";
import { startGeneratorJob, type RunningJob } from "./generator-job";
import { designKey } from "./design-key";
import { ResultCache } from "./result-cache";
import type { FixChange } from "./fix-text";
import type { SimulationConfig } from "./types";

export type ObjectiveId = "maxLoad" | "margin" | "height" | "length";
export type OptimizerStatus = "idle" | "running" | "done" | "error";

export interface OptimizationOptions {
  objective: ObjectiveId;
  variables: string[];
  annexRanges?: boolean;
  budget?: number;
}

export interface OptimizationProgress {
  phase: "feasibility" | "improve" | "verify";
  tested: number;
  budget: number;
  best: number | null;
}

export interface OptimizationResult {
  ok: boolean;
  objective: ObjectiveId;
  reason: string;
  tested: number;
  improved?: boolean;
  /** Se puede aplicar: tiene cambios y aprueba (mejora, o corrige un diseño que no aprobaba). */
  applicable?: boolean;
  /** El diseño no aprobaba (o aprobaba sin el margen): se partió de una corrección verificada. */
  corrected?: boolean;
  startReason?: "rejected" | "margin" | null;
  before?: number;
  start?: number;
  after?: number;
  improvement?: number;
  config?: SimulationConfig;
  changes?: FixChange[];
  limiting?: { text: string };
  verified?: boolean;
}

/** Optimizaciones cuyos resultados se recuerdan. */
export const OPTIMIZATION_CACHE_SIZE = 8;

/** Las entradas elegidas la última vez, con la clave del diseño para el que valen. */
export interface OptimizerInputs {
  design: string;
  objective: ObjectiveId;
  variables: string[];
  annexRanges: boolean;
}

/** Identidad de una optimización: el diseño, el objetivo, los valores (en cualquier orden) y los rangos; no el presupuesto. */
export function optimizationKey(config: SimulationConfig, options: OptimizationOptions): string {
  return designKey({
    design: designKey(config),
    objective: options.objective,
    variables: [...options.variables].sort(),
    annexRanges: options.annexRanges
  });
}

interface Search {
  key: string;
  job: RunningJob;
  progress: OptimizationProgress | null;
}

export class OptimizerJob {
  status = $state<OptimizerStatus>("idle");
  progress = $state.raw<OptimizationProgress | null>(null);
  result = $state.raw<OptimizationResult | null>(null);
  error = $state("");
  inputs = $state.raw<OptimizerInputs | null>(null);

  /** La clave de las entradas elegidas: lo único que se muestra. */
  #selected = "";
  #search: Search | null = null;
  /** La última búsqueda que falló, para mostrar su error solo con sus entradas. */
  #failed: { key: string; message: string } | null = null;
  readonly #cache = new ResultCache<string, OptimizationResult>(OPTIMIZATION_CACHE_SIZE);

  /** Busca con estas entradas; si ya se buscó (o se está buscando), lo muestra sin empezar otra vez. */
  start(config: SimulationConfig, options: OptimizationOptions): void {
    const key = optimizationKey(config, options);
    this.#selected = key;

    if (!this.#cache.has(key) && this.#search?.key !== key) this.#begin(key, config, options);
    this.#show();
  }

  /** Elige las entradas que se miran: muestra lo guardado o en curso para ellas, o nada. Con null, nada. */
  select(config: SimulationConfig | null, options?: OptimizationOptions): void {
    this.#selected = config && options ? optimizationKey(config, options) : "";
    this.#show();
  }

  isStored(config: SimulationConfig, options: OptimizationOptions): boolean {
    return this.#cache.has(optimizationKey(config, options));
  }

  /** Guarda las entradas elegidas para recuperarlas al volver al panel con el mismo diseño. */
  remember(config: SimulationConfig, objective: ObjectiveId, variables: readonly string[], annexRanges: boolean): void {
    this.inputs = { design: designKey(config), objective, variables: [...variables], annexRanges };
  }

  /**
   * Nadie mira (se cerró el panel). En el Worker la búsqueda termina en
   * segundo plano y queda guardada; en el hilo principal se detiene para no
   * gastar la interfaz.
   */
  leave(): void {
    if (this.#search && !this.#search.job.inWorker()) this.stop();
  }

  /** Detiene la búsqueda en curso; no deja resultado. */
  stop(): void {
    this.#search?.job.stop();
    this.#search = null;
    this.#show();
  }

  /** Detiene la búsqueda y deja de mostrar; lo guardado sigue guardado. */
  reset(): void {
    this.#selected = "";
    this.stop();
  }

  #begin(key: string, config: SimulationConfig, options: OptimizationOptions): void {
    this.#search?.job.stop();
    this.#failed = null;

    // Copia plana: el Worker no recibe proxies de Svelte.
    const plain = JSON.parse(JSON.stringify(config)) as SimulationConfig;
    const settings = { ...options, variables: [...options.variables] };
    const search: Search = { key, job: { stop: () => {}, inWorker: () => false }, progress: null };
    this.#search = search;

    search.job = startGeneratorJob<OptimizationProgress, OptimizationResult>({
      createWorker: () => new Worker(new URL("../ui/optimization.worker.js", import.meta.url), { type: "module" }),
      message: { config: plain, options: settings },
      createGenerator: () => optimizeDesign(plain, settings) as Generator<OptimizationProgress, OptimizationResult>,
      onProgress: progress => {
        search.progress = progress;
        if (this.#selected === key) this.progress = progress;
      },
      onDone: result => {
        if (this.#search === search) this.#search = null;
        this.#cache.set(key, result);
        this.#show();
      },
      onError: message => {
        if (this.#search === search) this.#search = null;
        this.#failed = { key, message };
        this.#show();
      }
    });
  }

  /** Muestra lo que hay para las entradas elegidas. */
  #show(): void {
    const key = this.#selected;
    const stored = key ? this.#cache.get(key) : undefined;
    const search = key && this.#search?.key === key ? this.#search : null;
    const failed = key && this.#failed?.key === key ? this.#failed : null;

    this.result = stored ?? null;
    this.progress = search ? search.progress : null;
    this.error = !stored && !search && failed ? failed.message : "";
    this.status = stored ? "done" : search ? "running" : this.error ? "error" : "idle";
  }
}
