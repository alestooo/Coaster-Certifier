<script lang="ts">
  import type { Snippet } from "svelte";

  /**
   * Interruptor de algo que se prende y se apaga al instante (role="switch"),
   * como las capas de un mapa. Espacio o Enter lo cambian. Lo que depende de
   * él (una leyenda) va debajo de la fila.
   */
  interface Props {
    checked: boolean;
    label: string;
    onChange: (checked: boolean) => void;
    children?: Snippet;
  }

  let { checked, label, onChange, children }: Props = $props();
</script>

<div class="switch-row">
  <button type="button" class="switch" role="switch" aria-checked={checked} onclick={() => onChange(!checked)}>
    <span class="label">{label}</span>
    <span class="track" aria-hidden="true"><span class="knob"></span></span>
  </button>
  {#if children}<div class="detail">{@render children()}</div>{/if}
</div>

<style>
  .switch {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-3);
    width: 100%;
    min-height: 34px;
    padding: 0 var(--space-2);
    border: 0;
    border-radius: var(--radius-sm);
    background: transparent;
    color: var(--text);
    font: inherit;
    font-size: var(--text-13);
    font-weight: var(--weight-bold);
    text-align: left;
    cursor: pointer;
  }

  .switch:hover {
    background: var(--surface-muted);
  }

  .switch:focus-visible {
    outline: none;
    box-shadow: var(--focus-ring);
  }

  .track {
    position: relative;
    flex: none;
    width: 30px;
    height: 18px;
    border-radius: var(--radius-pill);
    background: var(--border-strong);
    transition: background 0.15s;
  }

  .knob {
    position: absolute;
    top: 2px;
    left: 2px;
    width: 14px;
    height: 14px;
    border-radius: 50%;
    background: var(--surface);
    box-shadow: var(--shadow-sm);
    transition: translate 0.15s;
  }

  .switch[aria-checked="true"] .track {
    background: var(--primary);
  }

  .switch[aria-checked="true"] .knob {
    translate: 12px 0;
  }

  .detail {
    padding: 2px var(--space-2) var(--space-2);
  }

  @media (prefers-reduced-motion: reduce) {
    .track,
    .knob {
      transition: none;
    }
  }
</style>
