<script lang="ts">
  import type { Snippet } from "svelte";

  /**
   * Región única de avisos del taller, al costado como las notificaciones:
   * arriba a la derecha del lienzo, debajo de «Vista» y alineada con él, cerca
   * del botón del dictamen y lejos de la reproducción y la cámara (abajo). El
   * panel lateral es otra columna: no la tapa. En el teléfono va en la fila de
   * «Vista» (la franja que el encuadre deja sin pista), de borde a borde hasta
   * ese botón, y los avisos se apilan en el mismo lugar: el último queda arriba.
   * Con el medidor de fuerza g a la vista (también debajo de «Vista»), en el
   * escritorio los avisos van debajo de él.
   */
  let { children, belowGauge = false }: { children: Snippet; belowGauge?: boolean } = $props();
</script>

<div class="notices" class:below-gauge={belowGauge} role="region" aria-label="Avisos">
  {@render children()}
</div>

<style>
  .notices {
    /* Lo que ocupa el botón «Vista» (arriba a la derecha) con su margen: debajo, o al lado en el teléfono. */
    --side: calc(var(--space-3) + var(--canvas-control) + var(--space-2));

    position: absolute;
    top: var(--side);
    right: var(--space-3);
    z-index: 60;
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    width: min(340px, calc(100% - 2 * var(--space-3)));
    pointer-events: none;
  }

  .notices > :global(*) {
    pointer-events: auto;
  }

  /* Debajo del panel del medidor (`gaugePanel` en ui/renderer/hud.js: de 64 a 164 px). */
  .below-gauge {
    top: calc(164px + var(--space-2));
  }

  @media (max-width: 700px) {
    .notices {
      display: grid;
      top: var(--space-3);
      left: var(--space-3);
      right: var(--side);
      width: auto;
    }

    .notices > :global(*) {
      grid-area: 1 / 1;
    }
  }
</style>
