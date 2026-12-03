<script lang="ts">
  import PlaybackPill from "./PlaybackPill.svelte";
  import ZoomControls from "./ZoomControls.svelte";
  import HelpMenu from "./HelpMenu.svelte";
  import ViewMenu from "./ViewMenu.svelte";
  import type { ViewLayers } from "../../lib/view-layers";
  import type { Playback } from "../../lib/playback.svelte";
  import type { AuditStatus } from "../../lib/live-audit.svelte";
  import type { SimulationConfig, Track } from "../../lib/types";

  /**
   * Los controles que flotan sobre el lienzo: «Vista» arriba a la derecha; la
   * reproducción abajo a la izquierda; el zoom y la ayuda abajo a la derecha.
   * Los de abajo suben por encima de la hoja del panel (teléfono).
   */
  interface Props {
    layers: ViewLayers;
    onChangeLayers: (layers: ViewLayers) => void;
    config: SimulationConfig;
    track: Track;
    /** Hay un dictamen vigente del diseño que se ve. */
    current: boolean;
    /** El recorrido guiado muestra la Vista abierta. */
    viewHeld: boolean;
    playback: Playback;
    auditStatus: AuditStatus;
    /** Lo que tapa la hoja del panel abajo (px). */
    sheetCover: number;
    following: boolean;
    onZoom: (factor: number) => void;
    onFit: () => void;
    onFollow: () => void;
    help: { onGuide: () => void; onTour: () => void; onShortcuts: () => void; onCredits: () => void };
  }

  let { layers, onChangeLayers, config, track, current, viewHeld, playback, auditStatus, sheetCover, following, onZoom, onFit, onFollow, help }: Props =
    $props();

  /** Cuánto acerca o aleja cada botón de zoom. */
  const BUTTON_ZOOM_STEP = 1.4;

  let lift = $derived(sheetCover ? `0 ${-sheetCover}px` : undefined);
</script>

<div class="overlay top-right">
  <ViewMenu {layers} onChange={onChangeLayers} {config} {track} {current} held={viewHeld} />
</div>

<div class="overlay bottom-left" data-tour="playback" style:translate={lift}>
  <PlaybackPill {playback} {auditStatus} />
</div>

<div class="overlay bottom-right" style:translate={lift}>
  <ZoomControls {following} onZoomIn={() => onZoom(BUTTON_ZOOM_STEP)} onZoomOut={() => onZoom(1 / BUTTON_ZOOM_STEP)} {onFit} {onFollow} />
  <HelpMenu {...help} />
</div>

<style>
  .overlay {
    position: absolute;
    display: flex;
    gap: 8px;
    pointer-events: none;
  }

  .overlay > :global(*) {
    pointer-events: auto;
  }

  .top-right {
    top: 12px;
    right: 12px;
  }

  .bottom-left {
    left: 12px;
    bottom: 12px;
  }

  .bottom-right {
    right: 12px;
    bottom: 12px;
    gap: var(--space-2);
  }

  /* En el teléfono, la barra de reproducción sube sobre la hoja. */
  @media (max-width: 700px) {
    .bottom-left {
      right: 12px;
      bottom: 60px;
    }
  }
</style>
