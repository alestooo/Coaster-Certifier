<script lang="ts">
  import type ChartCard from "../lab/ChartCard.svelte";
  import { chartColumns, CHART_CARD_MIN_PX } from "../../lib/chart-layout";
  import type { ChartSpec, CustomAxes } from "../../ui/charts/chart-spec.js";
  import type { SimulationConfig, SimulationState, Track, Verdict } from "../../lib/types";

  /**
   * La grilla del panel de gráficas: 8 tarjetas en 4, 2 o 1 columnas según
   * el ancho, que llenan el alto del panel y se desplazan adentro si no
   * entran. La tarjeta llega con las gráficas (Chart.js), aparte.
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
    onCustomChange: (axes: CustomAxes) => void;
  }

  let { Card, specs, history, config, track, events, headState, canDownload, onCustomChange }: Props = $props();

  let width = $state(0);
  let columns = $derived(chartColumns(width));
</script>

<div class="board" bind:clientWidth={width} style:--columns={columns} style:--card-min={`${CHART_CARD_MIN_PX}px`}>
  {#each specs as spec (spec.kind)}
    <div class="cell" data-chart={spec.kind}>
      <Card {spec} {history} {config} {track} {events} {headState} {canDownload} {onCustomChange} />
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
  }

  .cell {
    display: flex;
    min-width: 0;
    min-height: 0;
  }
</style>
