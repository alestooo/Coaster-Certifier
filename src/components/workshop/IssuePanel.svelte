<script lang="ts">
  import { untrack } from "svelte";
  import { LoaderCircle } from "lucide-svelte";
  import Disclosure from "../ui/Disclosure.svelte";
  import ChangeCard from "./ChangeCard.svelte";
  import { explainFailure } from "../../physics/index.js";
  import { fixTitle } from "../../lib/fix-text";
  import { formatNumber } from "../../ui/format";
  import type { FixSearch } from "../../lib/fix-search.svelte";
  import type { PlainIssue } from "../../lib/audit";
  import type { AuditResult } from "../../lib/live-audit.svelte";
  import type { SimulationConfig } from "../../lib/types";

  /**
   * Contenido del panel «Problema»: qué pasa, por qué y las correcciones
   * verificadas (cada una simulada entera). Cada corrección es una tarjeta:
   * el puntero, el foco o un toque la muestran punteada sobre la pista, y el
   * clic, Enter o el segundo toque la aplican.
   */
  interface Props {
    issue: PlainIssue;
    result: AuditResult;
    fixes: FixSearch;
    /** Pista fantasma que se ve ahora. */
    ghost: SimulationConfig | null;
    onPreview: (config: SimulationConfig | null) => void;
    onApply: (config: SimulationConfig) => void;
  }

  let { issue, result, fixes, ghost, onPreview, onApply }: Props = $props();

  let explanation = $derived.by(() => {
    try {
      const violation = result.verdict.violations.find(candidate => candidate.code === issue.code);
      return explainFailure(result.final, result.config, violation).explanation as string;
    } catch {
      return "";
    }
  });

  // Busca (o muestra al instante, si ya se buscó) las correcciones de este diseño.
  $effect(() => {
    const config = result.config;
    untrack(() => fixes.start(config));
    return () => fixes.leave();
  });

  /** Muestra una corrección sobre la pista, o la quita si es la que se ve. */
  function preview(config: SimulationConfig, on: boolean) {
    if (on) {
      onPreview(config);
    } else if (ghost === config) {
      onPreview(null);
    }
  }

  /** «4,87 g máx · se detiene a los 18,9 s». */
  const outcome = (maxLoad: number, time: number) => `${formatNumber(maxLoad, 2)} g máx · se detiene a los ${formatNumber(time, 1)} s`;
</script>

<p class="detail">{issue.detail}</p>

{#if explanation}
  <Disclosure summary="Por qué pasa">
    <p class="why">{explanation}</p>
  </Disclosure>
{/if}

<h3>Correcciones verificadas</h3>

{#if fixes.status === "searching"}
  <p class="progress" role="status">
    <span class="spin"><LoaderCircle size={14} /></span>
    Comprobando {fixes.tested}{fixes.total ? ` de ${fixes.total}` : ""} diseños…
  </p>
{:else if fixes.status === "error" || (fixes.status === "done" && !fixes.options.length)}
  <p class="empty">{fixes.reason || "No se encontró una corrección que apruebe."}</p>
{/if}

{#if fixes.options.length}
  <ul aria-label="Correcciones verificadas">
    {#each fixes.options as option, index (index)}
      <li>
        <ChangeCard
          title={fixTitle(option)}
          changes={option.changes}
          result={outcome(option.maxLoad, option.time)}
          previewing={ghost === option.config}
          onPreview={on => preview(option.config, on)}
          onApply={() => onApply(option.config)}
        />
      </li>
    {/each}
  </ul>
{/if}

<style>
  .detail,
  .why,
  .progress,
  .empty {
    margin: 0;
    font-size: var(--text-12);
    line-height: 1.45;
    color: var(--text-soft);
  }

  .detail {
    margin-bottom: var(--space-2);
    font-size: var(--text-13);
    color: var(--text);
  }

  .why {
    color: var(--muted);
  }

  h3 {
    margin: var(--space-3) 0 var(--space-2);
    font-size: var(--text-11);
    font-weight: var(--weight-black);
    letter-spacing: 1.2px;
    text-transform: uppercase;
    color: var(--muted);
  }

  .progress {
    display: flex;
    align-items: center;
    gap: 6px;
  }

  .spin {
    display: inline-flex;
    animation: spin 1s linear infinite;
  }

  ul {
    display: grid;
    gap: var(--space-2);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  @keyframes spin {
    to {
      rotate: 360deg;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .spin {
      animation: none;
    }
  }
</style>
