<script lang="ts">
  import type { DownloadNotice } from "../lab/download-notice";
  import { untrack } from "svelte";
  import { ChartLine, Download } from "lucide-svelte";
  import LoadError from "../LoadError.svelte";
  import Button from "../ui/Button.svelte";
  import ResizeHandle from "../ui/ResizeHandle.svelte";
  import Segmented from "../ui/Segmented.svelte";
  import ChartBoard from "./ChartBoard.svelte";
  import { workshopParts } from "../../lib/workshop-parts";
  import { telemetryHeightLimits, defaultTelemetryHeight, loadTelemetryHeight, saveTelemetryHeight, forgetTelemetryHeight } from "../../lib/chart-layout";
  import { clampSize } from "../../lib/ui/resize";
  import { browserStorage } from "../../lib/browser-storage";
  // Solo las especificaciones: Chart.js viaja con ChartCard, que se precarga en reposo o al abrir las gráficas.
  import { chartSpecs, type ChartView } from "../../ui/charts/chart-spec.js";
  import type { Playback } from "../../lib/playback.svelte";
  import type { AuditResult, AuditStatus } from "../../lib/live-audit.svelte";
  import type { SimulationConfig, SimulationState, Track } from "../../lib/types";
  import { formatNumber } from "../../ui/format";
  import { createInitialState } from "../../physics/index.js";
  import { missingVerdictText } from "../../lib/run-status";

  interface Props {
    playback: Playback;
    /** Dictamen del diseño vigente (null mientras se audita). */
    result: AuditResult | null;
    /** Estado de la auditoría: si falló, los botones dicen que no hay dictamen en vez de pedir esperar. */
    status: AuditStatus;
    /** Diseño vigente: el tren parado en A cuando todavía no hay recorrido. */
    config: SimulationConfig;
    track: Track;
    open: boolean;
    /** Eje horizontal de las gráficas fijas y magnitudes de la personalizada (también las usan las descargas). */
    chartView: ChartView;
    /** Descarga las ocho gráficas que se ven, en un ZIP. */
    onDownloadAll: () => void;
    /** Cómo terminó la descarga de una gráfica suelta (lista, o el error con «Reintentar»). */
    onDownloadNotice: (notice: DownloadNotice) => void;
  }

  let { playback, result, status, config, track, open = $bindable(), chartView = $bindable(), onDownloadAll, onDownloadNotice }: Props = $props();

  /** La grilla: con una gráfica ampliada, Esc en cualquier lugar del panel vuelve a la grilla. */
  let board = $state<{ handleEscape: (event: KeyboardEvent) => void }>();

  let unavailableText = $derived(missingVerdictText(status));

  const J_PER_KJ = 1000;
  /** Durante la reproducción, las lecturas y el cabezal de las gráficas cambian a lo sumo cada tanto (ms de tiempo real). */
  const TELEMETRY_INTERVAL_MS = 100;

  const AXIS_OPTIONS = [
    { value: "time" as const, label: "Tiempo" },
    { value: "distance" as const, label: "Posición" }
  ];

  /**
   * Alto que eligió la persona (se recuerda), o null: el de por defecto para
   * esta ventana. El que se ve nunca sale de los límites de la ventana.
   */
  let chosenHeight = $state(loadTelemetryHeight(browserStorage()));
  let windowHeight = $state(typeof window === "undefined" ? 0 : window.innerHeight);
  let heightLimits = $derived(telemetryHeightLimits(windowHeight));
  let bodyHeight = $derived(clampSize(chosenHeight ?? defaultTelemetryHeight(windowHeight), heightLimits));

  /** Vuelve al alto por defecto, que sigue a la ventana: se olvida el elegido. */
  function resetHeight() {
    chosenHeight = null;
    forgetTelemetryHeight(browserStorage());
  }

  let specs = $derived(chartSpecs(chartView));
  let initial = $derived(createInitialState(config));
  let history = $derived(result?.history ?? [initial]);
  let events = $derived(result?.final.events ?? []);

  /**
   * El estado en el cabezal que muestra la telemetría: exacto en pausa y, al
   * reproducir, renovado a lo sumo cada TELEMETRY_INTERVAL_MS (un número que
   * cambia en cada cuadro no se alcanza a leer y obliga a rehacer el diseño).
   */
  let shown = $state.raw<SimulationState | null>(null);
  let shownAt = 0;
  $effect(() => {
    const state = playback.viewState;
    const now = performance.now();
    if (playback.playing && state !== null && now - shownAt < TELEMETRY_INTERVAL_MS) return;

    shown = state;
    shownAt = now;
  });

  /** El estado en el cabezal o, sin recorrido auditado, el tren parado en A. */
  let sample = $derived(shown ?? initial);
  /** Estado en el cabezal de las gráficas (null sin recorrido auditado: van enteras y sólidas). */
  let headState = $derived(result && shown ? shown : null);

  const charts = workshopParts.charts;
  $effect(() => {
    if (open) untrack(() => void charts.load());
  });
</script>

<svelte:window bind:innerHeight={windowHeight} />

<!-- Esc se escucha en todo el panel (fila de estado, borde, grilla): la grilla decide si vuelve de una ampliada. -->
<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<section class="telemetry" aria-label="Gráficas y lecturas" data-tour="charts" onkeydown={event => board?.handleEscape(event)}>
  {#if open}
    <ResizeHandle
      label="Alto de las gráficas"
      value={bodyHeight}
      min={heightLimits.min}
      max={heightLimits.max}
      onChange={height => (chosenHeight = height)}
      onCommit={height => saveTelemetryHeight(browserStorage(), height)}
      onReset={resetHeight}
    />
  {/if}

  <header>
    <button type="button" class="toggle toggle-button" aria-label="Gráficas" aria-expanded={open} aria-controls="telemetry-body" onclick={() => (open = !open)}>
      <ChartLine size={15} aria-hidden="true" />
      <span>Gráficas</span>
    </button>

    <dl class="readings">
      <div><dt>Rapidez</dt><dd>{formatNumber(sample.speed, 1)} <small>m/s</small></dd></div>
      <div><dt>Fuerza g</dt><dd>{formatNumber(sample.load, 2)} <small>g</small></dd></div>
      <div class="optional"><dt>Energía mecánica</dt><dd>{formatNumber(sample.energies.mechanical / J_PER_KJ, 1)} <small>kJ</small></dd></div>
      <div class="optional"><dt>Tramo</dt><dd class="section">{sample.section}</dd></div>
    </dl>

    {#if open}
      <div class="chart-tools">
        <Segmented label="Eje horizontal" size="sm" value={chartView.xAxis} options={AXIS_OPTIONS} onChange={xAxis => (chartView = { ...chartView, xAxis })} />
        <Button size="sm" icon={Download} disabled={!result} title={result ? undefined : unavailableText} onclick={onDownloadAll}>Descargar todas (ZIP)</Button>
      </div>
    {/if}
  </header>

  {#if open}
    <div class="body" id="telemetry-body" style:height={`${bodyHeight}px`}>
      {#await charts.promise}
        <p class="loading">Cargando gráficas…</p>
      {:then module}
        {#if module}
          <ChartBoard
            bind:this={board}
            Card={module.default}
            {specs}
            {history}
            {config}
            {track}
            {events}
            {headState}
            canDownload={result !== null}
            {unavailableText}
            onCustomChange={custom => (chartView = { ...chartView, custom })}
            {onDownloadNotice}
          />
        {/if}
      {:catch error}
        <LoadError message="No se pudieron descargar las gráficas." onRetry={() => charts.retry(error)} />
      {/await}
    </div>
  {/if}
</section>

<style>
  .loading {
    margin: 0;
    padding: 12px;
    font-size: 12.5px;
    color: var(--muted);
  }

  .telemetry {
    position: relative;
    min-width: 0;
    border-top: 1px solid var(--border);
    background: var(--surface);
  }

  header {
    display: flex;
    align-items: center;
    gap: 16px;
    min-height: 44px;
    padding: 0 12px;
  }

  button {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    height: 30px;
    border: 1px solid var(--border);
    border-radius: 8px;
    background: var(--surface);
    color: var(--text-soft);
    font: inherit;
    font-size: 12px;
    font-weight: 800;
    cursor: pointer;
  }

  .toggle {
    padding: 0 10px;
    background: var(--surface-soft);
  }

  .readings {
    display: flex;
    flex: 1;
    gap: 22px;
    min-width: 0;
    margin: 0;
    overflow: hidden;
  }

  .readings div {
    display: flex;
    align-items: baseline;
    gap: 6px;
    white-space: nowrap;
  }

  dt {
    font-size: 11px;
    font-weight: 800;
    color: var(--muted);
  }

  dd {
    margin: 0;
    font-size: 14px;
    font-weight: 900;
    font-variant-numeric: tabular-nums;
    color: var(--text);
  }

  dd small {
    font-size: 11px;
    font-weight: 800;
    color: var(--muted);
  }

  .section {
    font-size: 12.5px;
    font-weight: 800;
    color: var(--text-soft);
  }

  .chart-tools {
    display: flex;
    align-items: center;
    gap: 6px;
  }

  /* Con el dedo, el agarre del borde (24 px, ver ResizeHandle) entra 12 px en la cabecera:
     sus controles quedan por encima, y el agarre sigue en el resto del borde. */
  .toggle,
  .chart-tools {
    position: relative;
    z-index: 6;
  }

  /* El alto que eligió la persona: la grilla lo llena y, si sus filas no entran, se desplaza adentro. */
  .body {
    box-sizing: border-box;
    padding: var(--space-1) 12px 10px;
    overflow: auto;
  }

  @media (max-width: 1100px) {
    .optional {
      display: none !important;
    }
  }

  @media (max-width: 700px) {
    header {
      flex-wrap: wrap;
      gap: 8px 14px;
      padding: 6px 10px;
    }

    .chart-tools {
      width: 100%;
    }
  }

  @media (max-width: 420px) {
    .toggle span {
      display: none;
    }

    .readings {
      gap: 12px;
    }
  }
</style>
