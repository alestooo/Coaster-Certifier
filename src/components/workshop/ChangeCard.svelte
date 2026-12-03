<script lang="ts">
  import Sym from "../ui/Sym.svelte";
  import { changeSymbol, changeLabel, changeValues, changeTooltip, type FixChange } from "../../lib/fix-text";

  /**
   * Tarjeta de un diseño propuesto (una corrección verificada o el resultado
   * del optimizador): el gesto es la acción.
   * - Puntero encima o foco del teclado: se ve punteado sobre la pista.
   * - Clic o Enter: se aplica.
   * - Con el dedo: el primer toque lo muestra y el segundo lo aplica.
   * Sin `onApply` es solo lectura (un resultado que no se puede aplicar).
   */
  interface Props {
    title: string;
    changes: FixChange[];
    /** «4,87 g máx · se detiene a los 18,9 s». */
    result: string;
    /** Es el que se ve sobre la pista. */
    previewing: boolean;
    onPreview?: (on: boolean) => void;
    onApply?: () => void;
  }

  let { title, changes, result, previewing, onPreview, onApply }: Props = $props();

  /** Último puntero que la tocó («touch», «mouse», «pen»); vacío con el teclado. */
  let pointer = $state("");
  /**
   * Un toque ya la mostró: el próximo la aplica. Que se vea porque un cursor
   * quieto quedó encima (o el mouse que el navegador emula tras un toque) no
   * cuenta: con el dedo siempre hacen falta dos toques sobre la misma tarjeta.
   */
  let armed = $state(false);

  $effect(() => {
    if (!previewing) armed = false;
  });

  function enter(event: PointerEvent) {
    if (event.pointerType !== "touch") onPreview?.(true);
  }

  function leave(event: PointerEvent) {
    if (event.pointerType !== "touch") onPreview?.(false);
  }

  /** Solo el foco del teclado muestra: el de un clic o un toque no (el clic aplicaría de una). */
  function focused(event: FocusEvent) {
    if ((event.currentTarget as HTMLElement).matches(":focus-visible")) onPreview?.(true);
  }

  function clicked() {
    if (pointer === "touch" && !(armed && previewing)) {
      onPreview?.(true);
      armed = true;
      return;
    }

    pointer = "";
    onApply?.();
  }
</script>

{#snippet body()}
  <span class="title">{title}</span>
  <span class="changes">
    {#each changes as change (`${change.key}${change.element ?? ""}`)}
      <span class="change" title={changeTooltip(change)}>
        {#if change.before === null || change.after === null}
          <span class="values">{changeLabel(change)}</span>
        {:else}
          <span class="symbol"><Sym symbol={changeSymbol(change)} spoken={changeLabel(change)} /></span>
          <span class="values">{changeValues(change)}</span>
        {/if}
      </span>
    {/each}
  </span>
  <span class="result">{result}</span>
  {#if previewing && armed}
    <span class="hint" role="status">Tocá de nuevo para aplicar</span>
  {/if}
{/snippet}

{#if onApply}
  <button
    type="button"
    class="change-card interactive"
    class:previewing
    data-previewing={previewing ? "true" : "false"}
    onpointerdown={event => (pointer = event.pointerType)}
    onpointerenter={enter}
    onpointerleave={leave}
    onfocus={focused}
    onblur={() => onPreview?.(false)}
    onclick={clicked}
  >
    {@render body()}
  </button>
{:else}
  <div class="change-card">{@render body()}</div>
{/if}

<style>
  .change-card {
    display: grid;
    gap: var(--space-1);
    width: 100%;
    box-sizing: border-box;
    padding: 10px var(--space-3);
    border: 1px solid var(--border);
    border-radius: var(--radius-md);
    background: var(--surface);
    color: var(--text);
    font: inherit;
    text-align: left;
  }

  .interactive {
    cursor: pointer;
    transition: background 0.15s, border-color 0.15s;
  }

  .interactive:focus-visible {
    outline: none;
    box-shadow: var(--focus-ring);
  }

  /* La que se ve sobre la pista: punteada, como la pista corregida. */
  .previewing {
    border-style: dashed;
    border-color: var(--primary);
    background: var(--primary-soft);
  }

  .title {
    font-size: var(--text-13);
    font-weight: var(--weight-bold);
  }

  .changes {
    display: grid;
    gap: 2px;
  }

  .change {
    display: flex;
    align-items: baseline;
    gap: var(--space-2);
    font-size: var(--text-12);
    color: var(--text-soft);
    font-variant-numeric: tabular-nums;
  }

  .symbol {
    min-width: 3.5em;
    font-weight: var(--weight-bold);
    color: var(--text);
  }

  .result {
    font-size: var(--text-12);
    color: var(--muted);
  }

  .hint {
    font-size: var(--text-12);
    font-weight: var(--weight-bold);
    color: var(--primary-strong);
  }

  @media (prefers-reduced-motion: reduce) {
    .interactive {
      transition: none;
    }
  }
</style>
