<script lang="ts">
  import ReadoutCard from "./ReadoutCard.svelte";
  import type { Camera } from "../../ui/renderer/camera.js";

  interface Props {
    camera: Camera;
    /** Punto de la vía bajo el cursor (m). */
    x: number;
    y: number;
    section: string;
    lines: string[];
  }

  let { camera, x, y, section, lines }: Props = $props();

  /** Distancia de la lectura al punto (px): el punto es chico y no tiene manija. */
  const PROBE_CLEARANCE_PX = 14;

  let at = $derived({ x: camera.toX(x), y: camera.toY(y) });
</script>

<div class="probe" role="status" aria-live="off">
  <span class="dot" style:translate={`${at.x}px ${at.y}px`} aria-hidden="true"></span>
  <ReadoutCard {at} canvas={{ width: camera.width, height: camera.height }} clearance={PROBE_CLEARANCE_PX} title={section} {lines} />
</div>

<style>
  .probe {
    position: absolute;
    inset: 0;
    overflow: hidden;
    pointer-events: none;
  }

  .dot {
    position: absolute;
    left: -6px;
    top: -6px;
    width: 12px;
    height: 12px;
    border: 2px solid white;
    border-radius: 50%;
    background: var(--primary);
    box-shadow: 0 0 0 3px rgb(122 75 198 / 25%);
    box-sizing: border-box;
  }
</style>
