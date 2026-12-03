<script lang="ts">
  import { readoutPlacement } from "../../lib/readout-placement";
  import type { Box } from "../../lib/toolbar-placement";

  /**
   * Tarjeta de lectura (v, g y N) junto a un punto del lienzo: la de la sonda
   * que sigue al cursor sobre la vía y la de las manijas. Se mide y se coloca
   * en una esquina alrededor del punto, sin taparlo ni tapar `avoid`.
   */
  interface Props {
    id?: string;
    /** Punto que se lee, en px del lienzo. */
    at: { x: number; y: number };
    canvas: { width: number; height: number };
    avoid?: readonly Box[];
    /** Distancia mínima al punto (px). */
    clearance: number;
    title: string;
    lines: string[];
  }

  let { id, at, canvas, avoid = [], clearance, title, lines }: Props = $props();

  let width = $state(0);
  let height = $state(0);
  let placed = $derived(readoutPlacement(at, { width, height }, canvas, avoid, clearance));
</script>

<div
  {id}
  class="readout"
  role="tooltip"
  bind:offsetWidth={width}
  bind:offsetHeight={height}
  style:translate={`${placed.left}px ${placed.top}px`}
  style:visibility={width > 0 ? undefined : "hidden"}
>
  {#if title}<strong>{title}</strong>{/if}
  {#each lines as line, index (index)}<span>{line}</span>{/each}
</div>

<style>
  /* Encima de los pines, de las manijas elegidas y del menú del elemento (z 3 y 4): es lo que se está mirando.
     Las correcciones (z 5, más adelante en el DOM) quedan encima. */
  .readout {
    position: absolute;
    z-index: 5;
    top: 0;
    left: 0;
    display: grid;
    gap: 1px;
    width: max-content;
    max-width: 300px;
    padding: 6px 10px;
    border-radius: 10px;
    background: var(--tooltip-bg);
    color: var(--tooltip-text);
    font-size: 11.5px;
    font-variant-numeric: tabular-nums;
    line-height: 1.4;
    box-shadow: var(--shadow);
    pointer-events: none;
  }

  strong {
    font-size: 11px;
    font-weight: 900;
    color: var(--tooltip-muted);
  }
</style>
