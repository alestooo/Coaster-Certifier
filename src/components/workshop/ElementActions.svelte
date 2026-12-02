<script lang="ts">
  import { untrack } from "svelte";
  import { CircleDot, CircleOff, Magnet, Mountain, Plus, Trash2, Zap } from "lucide-svelte";
  import { insertAfter, removeElement, toggleLoop, type InsertKind } from "../../lib/track-edit";
  import type { SimulationConfig, TrackElement } from "../../lib/types";

  /**
   * Acciones del elemento elegido, en una columna: agregar a su lado un punto,
   * una colina, un lanzador o frenos de ajuste; poner o quitar el loop;
   * borrarlo. Si algo no se puede, dice por qué. En el escritorio va en el
   * menú flotante junto al elemento; en el teléfono, dentro de la hoja.
   */
  interface Props {
    config: SimulationConfig;
    index: number;
    /** `step`: una acción discreta, que es un paso de deshacer propio. */
    onTrack: (track: TrackElement[], step: boolean) => void;
    onSelect: (index: number | null) => void;
  }

  let { config, index, onTrack, onSelect }: Props = $props();

  let element = $derived(config.track[index] ?? null);
  let loop = $derived(element?.type === "point" ? (element.loop ?? null) : null);
  let reason = $state<string | null>(null);

  /** Nombre del menú (y del grupo, en la hoja): «Punto 2», «Colina 1», «Lanzador 1»… */
  let name = $derived.by(() => {
    if (!element) return "";
    const ordinal = (type: string) => config.track.slice(0, index + 1).filter(item => item.type === type).length;
    if (element.type === "hill") return `Colina ${ordinal("hill")}`;
    if (element.type === "end") return "Final del trazado";
    if (element.type === "booster") return `Lanzador ${ordinal("booster")}`;
    if (element.type === "trim") return `Frenos de ajuste ${ordinal("trim")}`;
    return `Punto ${index + 1}`;
  });

  let deleteLabel = $derived(
    element?.type === "hill" ? "Borrar colina" : element?.type === "booster" ? "Borrar lanzador" : element?.type === "trim" ? "Borrar frenos de ajuste" : "Borrar punto"
  );

  // Otro elemento: el motivo del anterior ya no corresponde.
  $effect(() => {
    void index;
    untrack(() => (reason = null));
  });

  function addAfter(kind: InsertKind) {
    const result = insertAfter(config, index, kind);
    if ("error" in result) {
      reason = result.error;
      return;
    }
    reason = null;
    onTrack(result.track, true);
    onSelect(result.index);
  }

  function switchLoop() {
    const result = toggleLoop(config, index);
    reason = result.reason;
    onTrack(result.track, true);
  }

  function remove() {
    const result = removeElement(config, index);
    if (!result) return;

    // Si sin él el trazado no se construye, queda elegido y el menú explica por qué.
    if ("error" in result) {
      reason = result.error;
      return;
    }
    reason = null;
    onTrack(result.track, true);
    onSelect(null);
  }
</script>

{#if element}
  <div class="actions" role="toolbar" aria-orientation="vertical" aria-label={name}>
    <button type="button" aria-label="Agregar punto" title="Agregar punto" onclick={() => addAfter("point")}><Plus size={14} /> <span>Agregar punto</span></button>
    <button type="button" aria-label="Agregar colina" title="Agregar colina" onclick={() => addAfter("hill")}><Mountain size={14} /> <span>Agregar colina</span></button>
    <button type="button" aria-label="Agregar lanzador" title="Agregar lanzador" onclick={() => addAfter("booster")}><Zap size={14} /> <span>Agregar lanzador</span></button>
    <button type="button" aria-label="Agregar frenos de ajuste" title="Agregar frenos de ajuste" onclick={() => addAfter("trim")}><Magnet size={14} /> <span>Agregar frenos de ajuste</span></button>
    {#if element.type === "point"}
      <button type="button" aria-label={loop ? "Quitar loop" : "Agregar loop"} title={loop ? "Quitar loop" : "Agregar loop"} onclick={switchLoop}>
        {#if loop}<CircleOff size={14} /> <span>Quitar loop</span>{:else}<CircleDot size={14} /> <span>Agregar loop</span>{/if}
      </button>
    {/if}
    {#if element.type !== "start" && element.type !== "end"}
      <hr aria-hidden="true" />
      <button type="button" class="danger" aria-label={deleteLabel} title={deleteLabel} onclick={remove}><Trash2 size={14} /> <span>{deleteLabel}</span></button>
    {/if}
    {#if reason}<em role="status">{reason}</em>{/if}
  </div>
{/if}

<style>
  .actions {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  hr {
    width: 100%;
    margin: 3px 0;
    border: 0;
    border-top: 1px solid var(--border);
  }

  em {
    padding: 4px 6px 2px;
    font-size: var(--text-12);
    font-style: normal;
    font-weight: var(--weight-bold);
    line-height: 1.4;
    color: var(--warn-text);
    white-space: normal;
  }

  button {
    display: flex;
    align-items: center;
    gap: 8px;
    width: 100%;
    height: 32px;
    padding: 0 10px;
    border: 0;
    border-radius: var(--radius-sm);
    background: transparent;
    color: var(--text-soft);
    font: inherit;
    font-size: var(--text-12);
    font-weight: var(--weight-bold);
    text-align: left;
    white-space: nowrap;
    cursor: pointer;
  }

  button:hover {
    background: var(--primary-soft);
    color: var(--primary-strong);
  }

  button:focus-visible {
    outline: none;
    box-shadow: var(--focus-ring);
  }

  button.danger:hover {
    background: var(--danger-soft);
    color: var(--danger-text);
  }
</style>
