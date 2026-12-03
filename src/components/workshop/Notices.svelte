<script lang="ts">
  import type { Snippet } from "svelte";

  /**
   * Región única de avisos del taller: arriba al centro del lienzo, cerca del
   * botón del dictamen y lejos de la reproducción, la cámara y la hoja del
   * teléfono. En el teléfono va en la fila del botón «Vista» (la franja que el
   * encuadre deja sin pista), de borde a borde hasta ese botón, y los avisos
   * se apilan en el mismo lugar: el último queda arriba.
   */
  let { children }: { children: Snippet } = $props();
</script>

<div class="notices" role="region" aria-label="Avisos">
  {@render children()}
</div>

<style>
  .notices {
    /* Lo que ocupa a cada lado el botón «Vista» (arriba a la derecha) con su margen. */
    --side: calc(var(--space-3) + var(--canvas-control) + var(--space-2));

    position: absolute;
    top: var(--space-3);
    left: 50%;
    z-index: 60;
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    width: min(400px, calc(100% - 2 * var(--side)));
    translate: -50% 0;
    pointer-events: none;
  }

  .notices > :global(*) {
    pointer-events: auto;
  }

  @media (max-width: 700px) {
    .notices {
      display: grid;
      left: var(--space-3);
      right: var(--side);
      width: auto;
      translate: none;
    }

    .notices > :global(*) {
      grid-area: 1 / 1;
    }
  }
</style>
