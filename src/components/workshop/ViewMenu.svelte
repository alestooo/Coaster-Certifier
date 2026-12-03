<script lang="ts">
  import { Layers } from "lucide-svelte";
  import Popover from "../ui/Popover.svelte";
  import Switch from "../ui/Switch.svelte";
  import Disclosure from "../ui/Disclosure.svelte";
  import PointLegend from "./PointLegend.svelte";
  import Sym from "../ui/Sym.svelte";
  import { FORCE_KINDS } from "../../ui/renderer/forces.js";
  import { legendItems } from "../../lib/load-profile";
  import { VIEW_LAYER_ROWS, type ViewLayers } from "../../lib/view-layers";
  import type { SimulationConfig, Track } from "../../lib/types";

  /**
   * Botón «Vista» del lienzo: qué se dibuja sobre la pista (capas con sus
   * leyendas) y qué es cada punto. Es de la vista, no de la simulación.
   */
  interface Props {
    layers: ViewLayers;
    onChange: (layers: ViewLayers) => void;
    config: SimulationConfig;
    /** Trazado que se ve: «Puntos de la pista» dice qué letras tiene. */
    track: Track;
    /** Hay un dictamen vigente del diseño que se ve (si no, la leyenda de la franja va tenue). */
    current: boolean;
    /** El recorrido guiado lo muestra: abierto y fijo hasta que lo suelte. */
    held?: boolean;
  }

  let { layers, onChange, config, track, current, held = false }: Props = $props();

  const uid = $props.id();
  const panelId = `${uid}-vista`;
  let trigger: HTMLButtonElement | undefined = $state();
  let open = $state(false);
  /** «Puntos de la pista» arranca plegado cada vez que se abre el panel. */
  let showPoints = $state(false);

  let tones = $derived(legendItems(config));

  function toggled(value: boolean) {
    open = value;
    if (value) showPoints = false;
  }
</script>

<button bind:this={trigger} type="button" class="trigger toggle-button" data-tour="view-button" popovertarget={panelId} aria-expanded={open} aria-label="Vista" title="Vista: qué se dibuja sobre la pista">
  <Layers size={16} aria-hidden="true" />
  <span class="text">Vista</span>
</button>

<Popover id={panelId} label="Vista" anchor={trigger} side="below" align="end" class="view-panel" onToggle={toggled} pinned={held} tour="view">
  <h2>Sobre la pista</h2>
  {#each VIEW_LAYER_ROWS as row (row.key)}
    {#if row.key === "ribbon"}
      <Switch checked={layers.ribbon} label={row.label} onChange={checked => onChange({ ...layers, ribbon: checked })}>
        {#if layers.ribbon}
          <ul class="tones" class:stale={!current} aria-label="Colores de la franja de fuerza g">
            {#each tones as tone (tone.tone)}
              <li><i class="dot {tone.tone}" aria-hidden="true"></i><span>{tone.text}</span><span class="detail">{tone.detail}</span></li>
            {/each}
          </ul>
        {/if}
      </Switch>
    {:else if row.key === "forces"}
      <Switch checked={layers.forces} label={row.label} onChange={checked => onChange({ ...layers, forces: checked })}>
        {#if layers.forces}
          <ul class="tones" aria-label="Fuerzas sobre el carro delantero">
            {#each FORCE_KINDS as kind (kind.id)}
              <li><i class="arrow" style:background={kind.color} aria-hidden="true"></i><span class="symbol"><Sym symbol={kind.symbol} /></span><span>{kind.name}</span></li>
            {/each}
          </ul>
        {/if}
      </Switch>
    {:else}
      <Switch checked={layers[row.key]} label={row.label} onChange={checked => onChange({ ...layers, [row.key]: checked })} />
    {/if}
  {/each}

  <div class="points">
    <Disclosure summary="Puntos de la pista" bind:open={showPoints}>
      <PointLegend {track} />
    </Disclosure>
  </div>
</Popover>

<style>
  .trigger {
    display: inline-flex;
    align-items: center;
    gap: var(--space-2);
    box-sizing: border-box;
    height: var(--canvas-control);
    padding: 0 var(--space-4);
    border: 1px solid var(--border);
    border-radius: var(--radius-pill);
    background: var(--overlay-surface);
    color: var(--text-soft);
    font: inherit;
    font-size: var(--text-13);
    font-weight: var(--weight-bold);
    box-shadow: var(--shadow-sm);
    backdrop-filter: blur(6px);
    cursor: pointer;
  }

  .trigger:hover {
    border-color: var(--primary);
  }

  .trigger:focus-visible {
    outline: none;
    box-shadow: var(--focus-ring);
  }

  :global(.popover-panel.view-panel) {
    width: min(300px, calc(100vw - 24px));
    padding: var(--space-2);
    box-sizing: border-box;
  }

  h2 {
    margin: var(--space-1) var(--space-2) var(--space-1);
    font-size: var(--text-11);
    font-weight: var(--weight-black);
    letter-spacing: 1.5px;
    text-transform: uppercase;
    color: var(--muted);
  }

  .tones {
    display: grid;
    gap: 3px;
    margin: 0;
    padding: 0;
    list-style: none;
    font-size: var(--text-12);
    color: var(--text-soft);
  }

  .tones.stale {
    opacity: 0.5;
  }

  .tones li {
    display: flex;
    align-items: center;
    gap: var(--space-2);
  }

  .tones .detail {
    margin-left: auto;
    color: var(--muted);
    font-variant-numeric: tabular-nums;
  }

  .dot {
    flex: none;
    width: 10px;
    height: 10px;
    border-radius: 50%;
  }

  /* Muestra de la flecha: el mismo color con que se dibuja sobre el carro. */
  .arrow {
    flex: none;
    width: 14px;
    height: 3px;
    border-radius: 2px;
  }

  .symbol {
    min-width: 4.5em;
    font-weight: var(--weight-bold);
    color: var(--text);
  }

  .comfort {
    background: var(--success);
  }

  .near {
    background: var(--accent);
  }

  .over {
    background: var(--danger);
  }

  .float {
    background: var(--float);
  }

  .points {
    margin-top: var(--space-2);
    padding: var(--space-2) var(--space-2) 0;
    border-top: 1px solid var(--border);
  }

  @media (max-width: 700px) {
    .trigger {
      justify-content: center;
      width: var(--canvas-control);
      padding: 0;
    }

    .text {
      display: none;
    }
  }
</style>
