<script lang="ts">
  import type { Snippet } from "svelte";

  /**
   * Región única de avisos del taller: abajo al centro del lienzo, por encima
   * de sus controles de abajo (y, así, de las gráficas). `lift` la sube
   * cuando la hoja del panel (teléfono) tapa la parte de abajo del lienzo.
   */
  interface Props {
    /** Cuánto tapa la hoja la parte de abajo del lienzo (px). */
    lift?: number;
    children: Snippet;
  }

  let { lift = 0, children }: Props = $props();
</script>

<div class="notices" role="region" aria-label="Avisos" style:--lift={`${lift}px`}>
  {@render children()}
</div>

<style>
  .notices {
    /* Arriba de la reproducción, la cámara y el (?) (a 12 px del borde, de un control de alto). */
    --clearance: calc(var(--canvas-control) + 2 * var(--space-3));

    position: absolute;
    left: 50%;
    bottom: calc(var(--lift) + var(--clearance));
    z-index: 60;
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    width: min(360px, calc(100% - 32px));
    translate: -50% 0;
    pointer-events: none;
  }

  .notices > :global(*) {
    pointer-events: auto;
  }

  /* En el teléfono la píldora de reproducción sube a 60 px del borde (ver Stage). */
  @media (max-width: 700px) {
    .notices {
      --clearance: calc(60px + var(--canvas-control) + var(--space-3));
    }
  }
</style>
