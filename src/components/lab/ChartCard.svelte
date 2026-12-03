<script lang="ts">
  import { onMount } from "svelte";
  import { Download, Maximize2, Minimize2 } from "lucide-svelte";
  import Button from "../ui/Button.svelte";
  import IconButton from "../ui/IconButton.svelte";
  import Select from "../ui/Select.svelte";
  import { CHART_KINDS, MAGNITUDES, magnitude, createPhysicsChart, updatePhysicsChart, destroyPhysicsChart, setChartHead, renderChartImage, specTitle, specFileId, chartHead } from "../../ui/charts/index.js";
  import type { ChartSpec, CustomAxes } from "../../ui/charts/chart-spec.js";
  import { chartAriaLabel, customChartAriaLabel } from "../../lib/chart-text";
  import { chartFileName } from "../../lib/report/files";
  import { designName } from "../../lib/report-text";
  import { downloadDataUrl } from "../../ui/export";
  import type { SimulationConfig, SimulationState, Track, Verdict } from "../../lib/types";
  import type { DownloadNotice } from "./download-notice";

  /**
   * Una tarjeta del panel de gráficas: el encabezado (nombre y unidad, o los
   * ejes de la personalizada, y la descarga) y la gráfica, que llena la celda.
   */
  interface Props {
    spec: ChartSpec;
    history: SimulationState[];
    config: SimulationConfig;
    track: Track;
    events: Verdict["violations"];
    /** Estado en el cabezal de la reproducción; null, la gráfica entera sólida. */
    headState: SimulationState | null;
    /** Hay un recorrido auditado del diseño que se ve: sin él no hay nada que descargar. */
    canDownload: boolean;
    /** Por qué no se puede descargar (tooltip del botón apagado). */
    unavailableText?: string;
    /** La personalizada cambia de magnitudes. */
    onCustomChange?: (axes: CustomAxes) => void;
    /** Cómo terminó la descarga de la imagen: lista, o el error con «Reintentar». */
    onDownloadNotice?: (notice: DownloadNotice) => void;
    /** La tarjeta ocupa todo el panel. */
    expanded?: boolean;
    onExpand?: () => void;
    onCollapse?: () => void;
  }

  let { spec, history, config, track, events, headState, canDownload, unavailableText = "Esperá el dictamen", onCustomChange, onDownloadNotice, expanded = false, onExpand, onCollapse }: Props = $props();

  /** Puntos dibujados en pantalla (la imagen descargada usa más). */
  const SCREEN_MAX_POINTS = 1500;
  /** Opciones de los ejes de la personalizada: el nombre y la unidad como detalle. */
  const MAGNITUDE_OPTIONS = MAGNITUDES.map(item => ({ value: item.id, label: item.label, description: item.unit }));

  let canvas: HTMLCanvasElement;
  let chart: ReturnType<typeof createPhysicsChart> | undefined;

  let custom = $derived(spec.kind === "custom" && "custom" in spec ? spec.custom : null);
  let title = $derived(specTitle(spec));
  let unit = $derived(CHART_KINDS.find(item => item.id === spec.kind)?.unit ?? "");
  let groupLabel = $derived(custom ? `Personalizada: ${title}` : title);
  let ariaLabel = $derived(
    custom ? customChartAriaLabel(title, magnitude(custom.x), history) : chartAriaLabel(title, "xAxis" in spec ? spec.xAxis : "time", history)
  );
  /** Opciones de dibujo: las de la especificación (eje o magnitudes) y el diseño. */
  let plotOptions = $derived({ ...spec, config, track, events, markers: true, sections: true });

  onMount(() => {
    chart = createPhysicsChart(canvas, spec.kind);

    return () => {
      if (chart) destroyPhysicsChart(chart);
      chart = undefined;
    };
  });

  $effect(() => {
    if (!chart) return;
    updatePhysicsChart(chart, history, { ...plotOptions, maxPoints: SCREEN_MAX_POINTS });
  });

  // Aparte: mover el cabezal no vuelve a diezmar ni a armar los datos.
  $effect(() => {
    if (!chart) return;
    setChartHead(chart, chartHead(spec, headState));
  });

  /** La imagen se dibuja aparte a 1600 × 900: no depende del tamaño de la tarjeta. Si falla, se avisa. */
  async function download() {
    try {
      const image = await renderChartImage(spec.kind, history, plotOptions, undefined, title);
      downloadDataUrl(chartFileName(specFileId(spec), designName(config), new Date()), image);
      onDownloadNotice?.({ kind: "success", message: `Gráfica «${title}» descargada (PNG)` });
    } catch (error) {
      console.error("No se pudo descargar la gráfica", error);
      onDownloadNotice?.({ kind: "error", message: `No se pudo descargar la gráfica «${title}».`, retry: () => void download() });
    }
  }
</script>

<div class="chart-card" role="group" aria-label={groupLabel}>
  <div class="chart-head">
    {#if custom}
      <div class="axes">
        <Select size="sm" label="Eje Y" prefix="Y" value={custom.y} options={MAGNITUDE_OPTIONS} onChange={y => onCustomChange?.({ y, x: custom.x })} />
        <Select size="sm" label="Eje X" prefix="X" value={custom.x} options={MAGNITUDE_OPTIONS} onChange={x => onCustomChange?.({ y: custom.y, x })} />
      </div>
    {:else}
      <strong>{title} <small>({unit})</small></strong>
    {/if}
    <div class="actions">
      {#if expanded}
        <Button size="sm" icon={Minimize2} data-action="collapse" onclick={() => onCollapse?.()}>Volver</Button>
      {:else}
        <IconButton label="Ampliar" icon={Maximize2} size="sm" data-action="expand" onclick={() => onExpand?.()} />
      {/if}
      <IconButton
        label="Descargar PNG"
        icon={Download}
        size="sm"
        disabled={!canDownload}
        title={canDownload ? "Descargar PNG" : unavailableText}
        onclick={download}
      />
    </div>
  </div>

  <!-- La figura se describe en el contenedor: el lienzo no admite el rol «img». -->
  <div class="chart-area" role="img" aria-label={ariaLabel}>
    <canvas bind:this={canvas} aria-hidden="true"></canvas>
  </div>
</div>

<style>
  .chart-card {
    display: flex;
    flex: 1;
    flex-direction: column;
    gap: var(--space-1);
    min-width: 0;
    min-height: 0;
  }

  .chart-head {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: var(--space-2);
    min-height: var(--control-sm);
  }

  .chart-head strong {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: var(--text-12);
    color: var(--text-soft);
  }

  .chart-head small {
    font-weight: var(--weight-bold);
    color: var(--muted);
  }

  .axes {
    display: flex;
    flex: 1;
    gap: var(--space-1);
    min-width: 0;
  }

  .axes > :global(.trigger) {
    flex: 1 1 0;
  }

  .actions {
    display: flex;
    flex: none;
    gap: 2px;
  }

  /* Chart.js mide este contenedor: llena lo que deja el encabezado, sin crecer con el lienzo. */
  .chart-area {
    position: relative;
    flex: 1;
    min-height: 0;
    width: 100%;
    overflow: hidden;
  }
</style>
