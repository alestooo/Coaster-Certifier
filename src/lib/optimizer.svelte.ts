/**
 * Optimización del diseño en segundo plano (Worker, o el hilo principal si
 * no hay): estado, progreso y resultado para el panel «Optimizar».
 *
 * Vive con el taller, no con el panel: cerrar el panel no tira una búsqueda
 * en el Worker, y los últimos resultados quedan guardados por sus entradas
 * (diseño, objetivo, valores y rangos). Lo que se muestra (`status`,
 * `progress`, `result`, `error`) es siempre lo de las entradas elegidas.
 */
import { optimizeDesign, OBJECTIVES } from "../physics/index.js";
import { formatNumber } from "../ui/format";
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
/** Diseños cuyas entradas elegidas se recuerdan (son chicas: alcanzan para deshacer varios pasos). */
const INPUTS_KEPT = 32;

/** Las entradas elegidas la última vez para un diseño, con su clave. */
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

/**
 * «Menor fuerza g máxima: 4,87 → 4,52 g · 7,2 % mejor». Si el objetivo es H y
 * H es uno de los cambios, su fila ya dice antes → después: solo «25,6 % mejor».
 * Pero si primero se corrigió el diseño, el porcentaje es contra el corregido
 * (no contra el H de la fila): la línea dice desde dónde.
 */
export function optimizationLine(
  outcome: Pick<OptimizationResult, "ok" | "corrected" | "start" | "before" | "after" | "improved" | "improvement" | "changes"> | null,
  objective: ObjectiveId,
  shown: (value: number | undefined) => string
): string {
  if (!outcome?.ok) return "";
  const from = outcome.corrected ? outcome.start : outcome.before;
  const better = outcome.improved && outcome.improvement !== undefined ? `${formatNumber(Math.abs(outcome.improvement) * 100, 1)} % mejor` : "";
  const heightRow = objective === "height" && !outcome.corrected && (outcome.changes ?? []).some(change => change.key === "initialHeight");
  if (heightRow) return better;
  return `${OBJECTIVES[objective].label}: ${shown(from)} → ${shown(outcome.after)}${better ? ` · ${better}` : ""}`;
}

/**
 * Texto del botón de búsqueda: sin nada guardado para las entradas elegidas,
 * invita a buscar; con un resultado guardado dice si aprobó («Ya optimizado»)
 * o no («Ya buscado»: con esos valores no se encontró un diseño que apruebe).
 */
export function searchLabel(status: OptimizerJob["status"], result: Pick<OptimizationResult, "ok"> | null): string {
  if (status !== "done" || !result) return "Buscar una mejora";
  return result.ok ? "Ya optimizado con estos valores" : "Ya buscado con estos valores";
}

export class OptimizerJob {
  status = $state<OptimizerStatus>("idle");
  progress = $state.raw<OptimizationProgress | null>(null);
  result = $state.raw<OptimizationResult | null>(null);
  error = $state("");

  /** La clave de las entradas elegidas: lo único que se muestra. */
  #selected = "";
  #search: Search | null = null;
  /** La última búsqueda que falló, para mostrar su error solo con sus entradas. */
  #failed: { key: string; message: string } | null = null;
  /** Alguien mira el panel; sin Worker, solo se busca lo que se mira. */
  #watching = false;
  readonly #cache = new ResultCache<string, OptimizationResult>(OPTIMIZATION_CACHE_SIZE);
  readonly #inputs = new ResultCache<string, OptimizerInputs>(INPUTS_KEPT);

  /** Busca con estas entradas; si ya se buscó (o se está buscando), lo muestra sin empezar otra vez. */
  start(config: SimulationConfig, options: OptimizationOptions): void {
    const key = optimizationKey(config, options);
    this.#selected = key;
    this.#watching = true;

    if (!this.#cache.has(key) && this.#search?.key !== key) this.#begin(key, config, options);
    this.#show();
  }

  /**
   * Elige las entradas que se miran: muestra lo guardado o en curso para
   * ellas, o nada (con null, nada). Una búsqueda para otras entradas sigue
   * en el Worker; en el hilo principal se detiene.
   */
  select(config: SimulationConfig | null, options?: OptimizationOptions): void {
    this.#selected = config && options ? optimizationKey(config, options) : "";
    this.#watching = true;
    this.#dropUnwatched();
    this.#show();
  }

  /**
   * Si hay un resultado guardado para estas entradas. La interfaz no lo usa (lo
   * guardado se ve al elegirlo); sirve para observar, sin elegirla, una búsqueda
   * que terminó en segundo plano (las pruebas del Worker).
   */
  isStored(config: SimulationConfig, options: OptimizationOptions): boolean {
    return this.#cache.has(optimizationKey(config, options));
  }

  /** Guarda las entradas elegidas para un diseño: se recuperan al volver a él (reabrir el panel, deshacer). */
  remember(config: SimulationConfig, objective: ObjectiveId, variables: readonly string[], annexRanges: boolean): void {
    const design = designKey(config);
    this.#inputs.set(design, { design, objective, variables: [...variables], annexRanges });
  }

  /** Las entradas elegidas la última vez para este diseño, o null. */
  inputsFor(config: SimulationConfig): OptimizerInputs | null {
    return this.#inputs.get(designKey(config)) ?? null;
  }

  /**
   * Nadie mira (se cerró el panel). En el Worker la búsqueda termina en
   * segundo plano y queda guardada; en el hilo principal se detiene para no
   * gastar la interfaz.
   */
  leave(): void {
    this.#watching = false;
    this.#dropUnwatched();
    this.#show();
  }

  /** Detiene la búsqueda en curso; no deja resultado. */
  stop(): void {
    this.#search?.job.stop();
    this.#search = null;
    this.#show();
  }

  #begin(key: string, config: SimulationConfig, options: OptimizationOptions): void {
    this.#search?.job.stop();
    this.#failed = null;

    // Copia plana: el Worker no recibe proxies de Svelte.
    const plain = JSON.parse(JSON.stringify(config)) as SimulationConfig;
    // Ordenados como en la clave: la búsqueda por coordenadas recorre los valores en orden.
    const settings = { ...options, variables: [...options.variables].sort() };
    const search: Search = { key, job: { stop: () => {}, inWorker: () => false }, progress: null };
    this.#search = search;

    search.job = startGeneratorJob<OptimizationProgress, OptimizationResult>({
      createWorker: () => new Worker(new URL("../ui/optimization.worker.js", import.meta.url), { type: "module" }),
      message: { config: plain, options: settings },
      createGenerator: () => optimizeDesign(plain, settings) as Generator<OptimizationProgress, OptimizationResult>,
      onProgress: progress => {
        search.progress = progress;
        // El Worker pudo no cargar después de cerrar el panel: en el hilo principal no se sigue.
        if (this.#dropUnwatched()) {
          this.#show();
          return;
        }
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

  /** Sin Worker, una búsqueda que nadie mira gasta la interfaz: se detiene. Dice si la detuvo. */
  #dropUnwatched(): boolean {
    const search = this.#search;
    if (!search || search.job.inWorker()) return false;
    if (this.#watching && search.key === this.#selected) return false;
    search.job.stop();
    this.#search = null;
    return true;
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
