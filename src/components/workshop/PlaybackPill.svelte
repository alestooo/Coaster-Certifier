<script lang="ts">
  import { Play, Pause, RotateCcw, SkipBack, SkipForward } from "lucide-svelte";
  import { PLAYBACK_SPEEDS, type Playback, type PlaybackSpeed } from "../../lib/playback.svelte";
  import type { AuditStatus } from "../../lib/live-audit.svelte";
  import { timeLabel, timelineValueText } from "../../lib/playback-text";
  import IconButton from "../ui/IconButton.svelte";

  let { playback, auditStatus }: { playback: Playback; auditStatus: AuditStatus } = $props();

  const SPEED_LABELS: Record<number, string> = { 0.25: "¼×", 0.5: "½×", 1: "1×", 2: "2×", 4: "4×" };
  /** Saltos de la línea de tiempo con el teclado (s): las flechas y RePág/AvPág. */
  const ARROW_STEP_S = 1;
  const PAGE_STEP_S = 5;

  let view = $derived(playback.viewState);
  /** Al final y en pausa, el botón principal repite desde A. */
  let repeat = $derived(playback.atEnd && !playback.playing);
  let mainLabel = $derived(playback.playing ? "Pausar" : repeat ? "Repetir" : "Reproducir");

  function cycleSpeed() {
    const index = PLAYBACK_SPEEDS.indexOf(playback.speed);
    playback.speed = PLAYBACK_SPEEDS[(index + 1) % PLAYBACK_SPEEDS.length] as PlaybackSpeed;
  }

  /**
   * Teclado de la línea de tiempo en segundos (con `step="any"` el navegador no
   * sabe cuánto saltar); el espacio reproduce y pausa, como en el resto del taller.
   */
  function onTimelineKey(event: KeyboardEvent) {
    if (event.key === " ") {
      event.preventDefault();
      playback.toggle();
      return;
    }

    const target: Record<string, number> = {
      ArrowRight: playback.time + ARROW_STEP_S,
      ArrowUp: playback.time + ARROW_STEP_S,
      ArrowLeft: playback.time - ARROW_STEP_S,
      ArrowDown: playback.time - ARROW_STEP_S,
      PageUp: playback.time + PAGE_STEP_S,
      PageDown: playback.time - PAGE_STEP_S,
      Home: 0,
      End: playback.duration
    };
    if (!(event.key in target)) return;

    event.preventDefault();
    if (event.key === "End") playback.toEnd();
    else playback.seek(target[event.key]);
  }
</script>

<div class="pill" role="toolbar" aria-label="Reproducción del recorrido">
  <button
    type="button"
    class="play"
    disabled={!playback.ready}
    aria-label={mainLabel}
    title={`${mainLabel} (espacio)`}
    onclick={() => playback.toggle()}
  >
    {#if playback.playing}<Pause size={18} />{:else if repeat}<RotateCcw size={18} />{:else}<Play size={18} />{/if}
  </button>

  <IconButton label="Volver al punto A" icon={SkipBack} disabled={!playback.ready} onclick={() => playback.toStart()} />
  <!-- Habilitado también al final: deshabilitarlo al activarlo dejaba el foco del teclado en el documento. -->
  <IconButton label="Saltar al final" icon={SkipForward} disabled={!playback.ready} onclick={() => playback.toEnd()} />

  <label class="timeline">
    <span class="visually-hidden">Línea de tiempo del recorrido</span>
    <input
      type="range"
      min="0"
      max={playback.duration}
      step="any"
      value={playback.time}
      disabled={!playback.ready}
      aria-valuetext={timelineValueText(playback.time, playback.duration)}
      oninput={event => playback.seek((event.currentTarget as HTMLInputElement).valueAsNumber)}
      onkeydown={onTimelineKey}
    />
  </label>

  <span class="time" title={view?.section ?? ""}>{timeLabel({ ready: playback.ready, auditStatus, time: playback.time, duration: playback.duration })}</span>

  <button type="button" class="speed" aria-label={`Velocidad de reproducción: ${SPEED_LABELS[playback.speed]}`} title="Velocidad de reproducción" onclick={cycleSpeed}>
    {SPEED_LABELS[playback.speed]}
  </button>
</div>

<style>
  .pill {
    display: flex;
    align-items: center;
    gap: 4px;
    padding: 4px 10px 4px 4px;
    border: 1px solid var(--border);
    border-radius: 999px;
    background: var(--overlay-surface);
    box-shadow: var(--shadow-sm);
    backdrop-filter: blur(6px);
  }

  button {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 32px;
    height: 32px;
    border: 0;
    border-radius: 50%;
    background: transparent;
    color: var(--text-soft);
    cursor: pointer;
  }

  button:hover:not(:disabled) {
    background: var(--surface-soft);
  }

  button:disabled {
    opacity: 0.4;
    cursor: default;
  }

  .pill :global(.icon-button) {
    border-radius: 50%;
  }

  .play {
    width: 38px;
    height: 38px;
    background: var(--primary);
    color: white;
  }

  .play:hover:not(:disabled) {
    background: var(--primary-strong);
  }

  .timeline {
    display: flex;
    width: clamp(90px, 18vw, 220px);
  }

  .timeline input {
    width: 100%;
    accent-color: var(--primary);
  }

  .time {
    min-width: 64px;
    font-size: 12px;
    font-weight: 800;
    font-variant-numeric: tabular-nums;
    color: var(--text-soft);
  }

  .speed {
    width: auto;
    min-width: 34px;
    padding: 0 6px;
    border-radius: 8px;
    font: inherit;
    font-size: 12px;
    font-weight: 900;
  }

  .visually-hidden {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip: rect(0 0 0 0);
    white-space: nowrap;
  }

  @media (max-width: 700px) {
    .pill {
      width: 100%;
      box-sizing: border-box;
    }

    .timeline {
      flex: 1;
      width: auto;
    }
  }
</style>
