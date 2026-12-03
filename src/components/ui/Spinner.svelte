<script lang="ts">
  import { LoaderCircle } from "lucide-svelte";

  /**
   * El indicador de carga de la app: gira mientras algo está en curso. Con
   * «reducir movimiento» gira más lento en vez de quedarse quieto: es lo que
   * avisa que la app sigue trabajando.
   */
  let { size = 16 }: { size?: number } = $props();
</script>

<span class="spinner" aria-hidden="true"><LoaderCircle {size} /></span>

<style>
  .spinner {
    display: inline-flex;
    flex: none;
    animation: spin 1s linear infinite;
  }

  @keyframes spin {
    to {
      rotate: 360deg;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .spinner {
      animation-duration: 2.4s;
    }
  }
</style>
