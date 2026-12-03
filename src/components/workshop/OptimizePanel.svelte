<script lang="ts">
  import { untrack } from "svelte";
  import { Sparkles, Square, Check } from "lucide-svelte";
  import Button from "../ui/Button.svelte";
  import Segmented from "../ui/Segmented.svelte";
  import Meter from "../ui/Meter.svelte";
  import Sym from "../ui/Sym.svelte";
  import ChangeCard from "./ChangeCard.svelte";
  import { fixTitle } from "../../lib/fix-text";
  import { optimizationVariables, defaultVariables, OBJECTIVES, OPTIMIZATION_BUDGET } from "../../physics/index.js";
  import type { OptimizerJob, ObjectiveId } from "../../lib/optimizer.svelte";
  import { formatNumber } from "../../ui/format";
  import { valueDecimals } from "../../lib/value-format";
  import { designKey } from "../../lib/design-key";
  import type { AuditResult } from "../../lib/live-audit.svelte";
  import type { SimulationConfig } from "../../lib/types";

  /**
   * Optimizador: elige un objetivo y qué valores se pueden cambiar, busca en
   * segundo plano y muestra el resultado verificado en una tarjeta: con el
   * puntero, el foco o un toque se ve punteado sobre la pista; con el clic
   * (o el segundo toque) se aplica.
   * Aplicar pasa por el historial del diseño: el taller avisa con «Deshacer».
   *
   * El trabajo es del taller: cerrar el panel no tira una búsqueda en el
   * Worker y, al volver con las mismas entradas, se ve lo ya optimizado.
   */
  interface Props {
    /** El optimizador del taller (sigue aunque el panel se cierre). */
    job: OptimizerJob;
    /** Diseño auditado (configuración y dictamen). */
    result: AuditResult | null;
    /** Clave del borrador tal como se auditaría (`designKey`): si no es la del diseño auditado, el resultado no vale. */
    draftKey: string;
    /** Pista fantasma que se ve ahora (la del resultado si se lo está mirando). */
    ghost: SimulationConfig | null;
    /** Muestra (o quita, con null) la pista fantasma del resultado. */
    onPreview: (config: SimulationConfig | null) => void;
    onApply: (config: SimulationConfig) => void;
  }

  let { job, result, draftKey, ghost, onPreview, onApply }: Props = $props();

  const OBJECTIVE_OPTIONS: { value: ObjectiveId; label: string; ariaLabel: string }[] = [
    { value: "maxLoad", label: "Fuerza g", ariaLabel: OBJECTIVES.maxLoad.label },
    { value: "margin", label: "Margen", ariaLabel: OBJECTIVES.margin.label },
    { value: "height", label: "Altura", ariaLabel: OBJECTIVES.height.label },
    { value: "length", label: "Largo", ariaLabel: OBJECTIVES.length.label }
  ];

  const PHASES = { feasibility: "Buscando un diseño que apruebe", improve: "Mejorando", verify: "Verificando con la simulación completa" } as const;

  let objective = $state<ObjectiveId>("maxLoad");
  let annexRanges = $state(true);
  let chosen = $state<string[]>([]);

  let config = $derived(result?.config ?? null);
  let catalog = $derived(config ? optimizationVariables(config, { annexRanges }) : []);
  let unit = $derived(OBJECTIVES[objective].unit);
  let outcome = $derived(job.result);

  /** Valores por defecto: los del elemento crítico del objetivo, más H. */
  function resetChoice() {
    chosen = result ? defaultVariables(result.config, { verdict: result.verdict }, objective) : [];
  }

  let currentDesign = $derived(config ? designKey(config) : "");

  // Otro diseño: las entradas que se eligieron para él la última vez, o las
  // por defecto. Otro objetivo: los valores por defecto de ese objetivo.
  let seenDesign: string | null = null;
  let seenObjective: ObjectiveId | null = null;
  $effect(() => {
    const design = currentDesign;
    const goal = objective;
    untrack(() => {
      const remembered = design !== seenDesign && config ? job.inputsFor(config) : null;
      if (remembered) {
        objective = remembered.objective;
        chosen = [...remembered.variables];
        annexRanges = remembered.annexRanges;
      } else if (design !== seenDesign || goal !== seenObjective) {
        resetChoice();
      }
      seenDesign = design;
      seenObjective = objective;
    });
  });

  // Cada cambio de entradas muestra lo que el trabajo tiene para ellas
  // (guardado, en curso o nada). Mientras el borrador no es el diseño
  // auditado (se edita, todavía se audita o no es válido), lo mostrado sería
  // de otro diseño: no se muestra nada.
  let stale = $derived(draftKey !== currentDesign);
  $effect(() => {
    const target = stale ? null : config;
    const options = { objective, variables: [...chosen], annexRanges, budget: OPTIMIZATION_BUDGET };
    untrack(() => {
      onPreview(null);
      job.select(target, options);
      if (config) job.remember(config, options.objective, options.variables, options.annexRanges);
    });
  });

  $effect(() => () => {
    job.leave();
    onPreview(null);
  });

  /** Ya hay un resultado guardado para estas entradas: buscar de nuevo daría lo mismo. */
  let optimized = $derived(job.status === "done");

  function toggle(id: string) {
    chosen = chosen.includes(id) ? chosen.filter(item => item !== id) : [...chosen, id];
  }

  function search() {
    if (!config) return;
    job.start(config, { objective, variables: chosen, annexRanges, budget: OPTIMIZATION_BUDGET });
  }

  function apply() {
    if (!outcome?.config) return;
    onApply(outcome.config);
  }

  /** Muestra el resultado sobre la pista, o lo quita si es el que se ve. */
  function preview(on: boolean) {
    const config = outcome?.config ?? null;
    if (on) {
      onPreview(config);
    } else if (config && ghost === config) {
      onPreview(null);
    }
  }

  /**
   * «Menor fuerza g máxima: 4,87 → 4,52 g · 7,2 % mejor». Si el objetivo es H
   * y H es uno de los cambios, su fila ya dice antes → después: solo «25,6 % mejor».
   */
  let resultLine = $derived.by(() => {
    if (!outcome?.ok) return "";
    const from = outcome.corrected ? outcome.start : outcome.before;
    const better = outcome.improved && outcome.improvement !== undefined ? `${formatNumber(Math.abs(outcome.improvement) * 100, 1)} % mejor` : "";
    const heightRow = objective === "height" && (outcome.changes ?? []).some(change => change.key === "initialHeight");
    if (heightRow) return better;
    return `${OBJECTIVES[objective].label}: ${shown(from)} → ${shown(outcome.after)}${better ? ` · ${better}` : ""}`;
  });

  /** Valor del objetivo con su unidad. */
  const shown = (value: number | undefined) => (value === undefined ? "—" : `${formatNumber(value, unit === "g" ? 2 : 1)} ${unit}`);
</script>

{#if !result}
  <p class="note">El dictamen todavía se está calculando.</p>
{:else}
  <section class="group" aria-label="Objetivo">
    <h3>Objetivo</h3>
    <Segmented label="Objetivo de la optimización" block size="sm" value={objective} options={OBJECTIVE_OPTIONS} onChange={value => (objective = value)} />
  </section>

  <section class="group" aria-label="Valores que se pueden cambiar">
    <h3>Valores que se pueden cambiar</h3>
    <div class="chips">
      {#each catalog as variable (variable.id)}
        {@const on = chosen.includes(variable.id)}
        <button
          type="button"
          class="chip toggle-button"
          aria-pressed={on}
          aria-label={variable.label}
          title={`${variable.label}: de ${formatNumber(variable.range[0] / variable.scale, valueDecimals(variable.key))} a ${formatNumber(variable.range[1] / variable.scale, valueDecimals(variable.key))} ${variable.unit}`}
          onclick={() => toggle(variable.id)}
        >
          {#if on}<Check size={12} aria-hidden="true" />{/if}
          <Sym symbol={variable.symbol} />
          <span>{variable.label}</span>
        </button>
      {/each}
    </div>
    <label class="annex">
      <input type="checkbox" bind:checked={annexRanges} />
      <span>Respetar los rangos del anexo (Tabla 2)</span>
    </label>
  </section>

  <section class="group" aria-label="Búsqueda">
    {#if job.status === "running"}
      {@const progress = job.progress}
      <p class="status" role="status">
        {progress ? PHASES[progress.phase] : "Preparando"} · simulación {progress?.tested ?? 0} de {OPTIMIZATION_BUDGET}
        {#if progress?.best !== null && progress?.best !== undefined} · mejor: {shown(progress.best)}{/if}
      </p>
      <Meter label="Simulaciones de la optimización" value={progress?.tested ?? 0} min={0} max={OPTIMIZATION_BUDGET} tone="ok" />
      <div class="actions">
        <Button variant="secondary" onclick={() => job.stop()} icon={Square}>Detener</Button>
      </div>
    {:else}
      <div class="actions">
        <Button variant="primary" onclick={search} disabled={chosen.length === 0 || optimized} icon={Sparkles}>
          {optimized ? "Ya optimizado con estos valores" : "Buscar una mejora"}
        </Button>
      </div>
      {#if chosen.length === 0}<p class="note">Elegí al menos un valor para cambiar.</p>{/if}
    {/if}

    {#if job.status === "error"}<p class="warning" role="alert">{job.error}</p>{/if}
  </section>

  {#if outcome}
    <section class="group result" aria-label="Resultado de la optimización">
      {#if !outcome.ok}
        <p class="warning" role="status">{outcome.reason}</p>
      {:else}
        <h3>Resultado</h3>
        {#if outcome.corrected}
          <p class="note">
            {outcome.startReason === "margin" ? "El diseño aprobaba sin el margen de 0,02 g que exigen las correcciones" : "El diseño no aprobaba"}:
            primero se corrigió ({shown(outcome.start)}){outcome.improved ? " y después se mejoró" : "; con esos valores no se encontró una mejora mayor"}.
          </p>
        {/if}
        <ChangeCard
          title={fixTitle({ changes: outcome.changes ?? [] })}
          changes={outcome.changes ?? []}
          result={resultLine}
          previewing={!!outcome.config && ghost === outcome.config}
          onPreview={outcome.applicable ? preview : undefined}
          onApply={outcome.applicable ? apply : undefined}
        />
        {#if outcome.reason}<p class="note">{outcome.reason}</p>{/if}
        {#if outcome.limiting}
          <p class="limit"><strong>Qué limita la mejora:</strong> {outcome.limiting.text}.</p>
        {/if}
        <p class="note">Verificado con la simulación completa (dt 0,01 s) · {outcome.tested} simulaciones.</p>
      {/if}
    </section>
  {/if}
{/if}

<style>
  .group {
    padding: var(--space-3) 0;
    border-bottom: 1px solid var(--border);
  }

  .group:last-child {
    border-bottom: 0;
  }

  h3 {
    margin: 0 0 var(--space-2);
    font-size: var(--text-12);
    font-weight: var(--weight-bold);
    color: var(--primary-strong);
  }

  .chips {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }

  .chip {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    min-height: var(--control-sm);
    padding: 0 10px;
    border: 1px solid var(--border-strong);
    border-radius: var(--radius-pill);
    background: var(--surface);
    color: var(--text-soft);
    font: inherit;
    font-size: var(--text-12);
    cursor: pointer;
  }

  .chip:focus-visible {
    outline: 2px solid var(--focus-ring);
    outline-offset: 2px;
  }

  .annex {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    margin-top: var(--space-3);
    font-size: var(--text-12);
    color: var(--text-soft);
  }

  .annex input {
    width: 16px;
    height: 16px;
    accent-color: var(--primary);
  }

  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
    margin-top: var(--space-2);
  }

  .status {
    margin: 0 0 var(--space-2);
    font-size: var(--text-12);
    color: var(--text-soft);
    font-variant-numeric: tabular-nums;
  }

  .limit {
    margin: var(--space-3) 0 0;
    padding: var(--space-2) var(--space-3);
    border-radius: var(--radius-md);
    background: var(--surface-soft);
    font-size: var(--text-12);
    line-height: 1.45;
    color: var(--text-soft);
  }

  .warning {
    margin: var(--space-2) 0 0;
    padding: var(--space-2) var(--space-3);
    border-radius: var(--radius-md);
    background: var(--accent-soft);
    color: var(--warn-text);
    font-size: var(--text-12);
    line-height: 1.45;
  }

  .note {
    margin: var(--space-2) 0 0;
    font-size: var(--text-12);
    line-height: 1.45;
    color: var(--muted);
  }
</style>
