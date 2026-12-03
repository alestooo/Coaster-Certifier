<script lang="ts">
  import { ZoomIn, ZoomOut, Maximize, LocateFixed } from "lucide-svelte";
  import IconButton from "../ui/IconButton.svelte";

  interface Props {
    following: boolean;
    onZoomIn: () => void;
    onZoomOut: () => void;
    onFit: () => void;
    onFollow: () => void;
    /** En columna (teléfono, bajo «Vista») en lugar de en fila. */
    vertical?: boolean;
  }

  let { following, onZoomIn, onZoomOut, onFit, onFollow, vertical = false }: Props = $props();
</script>

<div class="zoom" class:vertical role="toolbar" aria-label="Cámara" aria-orientation={vertical ? "vertical" : undefined}>
  <IconButton label="Alejar" icon={ZoomOut} onclick={onZoomOut} />
  <IconButton label="Ver todo el trazado" icon={Maximize} title="Ver todo el trazado (doble clic en el fondo)" onclick={onFit} />
  <IconButton label="Acercar" icon={ZoomIn} title="Acercar (rueda del ratón)" onclick={onZoomIn} />
  <span class="divider" aria-hidden="true"></span>
  <IconButton label="Seguir al tren" icon={LocateFixed} pressed={following} onclick={onFollow} />
</div>

<style>
  .zoom {
    display: flex;
    align-items: center;
    gap: 2px;
    box-sizing: border-box;
    height: var(--canvas-control);
    padding: 4px;
    border: 1px solid var(--border);
    border-radius: 999px;
    background: var(--overlay-surface);
    box-shadow: var(--shadow-sm);
    backdrop-filter: blur(6px);
  }

  /* En la barra flotante los botones son redondos, como la barra. */
  .zoom :global(.icon-button) {
    border-radius: 50%;
  }

  .divider {
    width: 1px;
    height: 18px;
    margin: 0 2px;
    background: var(--border);
  }

  .vertical {
    flex-direction: column;
    width: var(--canvas-control);
    height: auto;
  }

  .vertical .divider {
    width: 18px;
    height: 1px;
    margin: 2px 0;
  }
</style>
