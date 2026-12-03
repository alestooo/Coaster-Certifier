<script lang="ts">
  import type { DownloadNotice } from "../lab/download-notice";
  import { tick } from "svelte";
  import type ChartCard from "../lab/ChartCard.svelte";
  import { chartColumns, CHART_CARD_MIN_PX } from "../../lib/chart-layout";
  import { specTitle, type ChartSpec, type CustomAxes } from "../../ui/charts/chart-spec.js";
  import type { SimulationConfig, SimulationState, Track, Verdict } from "../../lib/types";

  /**
   * La grilla del panel de gráficas: 8 tarjetas en 4, 2 o 1 columnas según
   * el ancho, que llenan el alto del panel y se desplazan adentro si no
   * entran. «Ampliar» deja una sola tarjeta en todo el panel; «Volver» o Esc
   * regresan a la grilla con el foco en su «Ampliar» (Esc lo atiende todo el
   * panel, con `handleEscape`). La tarjeta llega con las gráficas (Chart.js), aparte.
   */
  interface Props {
    Card: typeof ChartCard;
    specs: ChartSpec[];
    history: SimulationState[];
    config: SimulationConfig;
    track: Track;
    events: Verdict["violations"];
    headState: SimulationState | null;
    canDownload: boolean;
    unavailableText: string;
    onCustomChange: (axes: CustomAxes) => void;
    /** Cómo terminó la descarga de una gráfica suelta (lista, o el error con «Reintentar»). */
    onDownloadNotice: (notice: DownloadNotice) => void;
  }

  let { Card, specs, history, config, track, events, headState, canDownload, unavailableText, onCustomChange, onDownloadNotice }: Props = $props();

  let board: HTMLDivElement;
  let width = $state(0);
  /** La gráfica ampliada (su `kind`), o null con la grilla. */
  let expanded = $state<string | null>(null);
  let shown = $derived(expanded === null ? specs : specs.filter(spec => spec.kind === expanded));
  let columns = $derived(expanded === null ? chartColumns(width) : 1);
  let expandedTitle = $derived(shown.length === 1 && expanded !== null ? specTitle(shown[0]) : null);

  /** Lleva el foco a un botón de una tarjeta, cuando ya está dibujada. */
  async function focusAction(kind: string, action: "expand" | "collapse") {
    await tick();
    board.querySelector<HTMLElement>(`[data-chart="${kind}"] [data-action="${action}"]`)?.focus();
  }

  function expand(kind: string) {
    expanded = kind;
    void focusAction(kind, "collapse");
  }

  function collapse() {
    const kind = expanded;
    if (kind === null) return;
    expanded = null;
    void focusAction(kind, "expand");
  }

  /**
   * Esc vuelve a la grilla desde cualquier lugar del panel (la fila de estado,
   * el borde); una lista u otro menú abierto se cierra primero (no llega acá o está abierto).
   */
  export function handleEscape(event: KeyboardEvent) {
    if (event.key !== "Escape" || expanded === null || event.defaultPrevented) return;
    if (document.querySelector(":popover-open")) return;
    event.preventDefault();
    collapse();
  }
</script>

<!-- Ampliada, el panel toma el foco al hacer clic en la gráfica: así Esc llega al panel y no al taller. -->
<!-- El tabindex es -1 o ninguno (Svelte no puede leerlo de la expresión). -->
<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
<div
  class="board"
  bind:this={board}
  bind:clientWidth={width}
  role={expandedTitle ? "group" : undefined}
  aria-label={expandedTitle ? `Gráfica ampliada: ${expandedTitle}` : undefined}
  tabindex={expanded === null ? undefined : -1}
  style:--columns={columns}
  style:--card-min={`${CHART_CARD_MIN_PX}px`}
>
  {#each shown as spec (spec.kind)}
    <div class="cell" data-chart={spec.kind}>
      <Card
        {spec}
        {history}
        {config}
        {track}
        {events}
        {headState}
        {canDownload}
        {unavailableText}
        {onCustomChange}
        {onDownloadNotice}
        expanded={expanded === spec.kind}
        onExpand={() => expand(spec.kind)}
        onCollapse={collapse}
      />
    </div>
  {/each}
</div>

<style>
  .board {
    display: grid;
    grid-template-columns: repeat(var(--columns), minmax(0, 1fr));
    grid-auto-rows: minmax(var(--card-min), 1fr);
    gap: var(--space-3) var(--space-3);
    height: 100%;
    min-height: 0;
    outline: none;
  }

  .cell {
    display: flex;
    min-width: 0;
    min-height: 0;
  }
</style>
