<script lang="ts">
  import { tick, untrack } from "svelte";
  import { X } from "lucide-svelte";
  import Button from "../ui/Button.svelte";
  import IconButton from "../ui/IconButton.svelte";
  import { TOUR_STEPS, placeCard, type Rect, type TourStep } from "../../lib/tour";
  import { SceneRequests, sceneFailureNote } from "../../lib/tour-scenes";

  /**
   * Recorrido guiado: cada paso le pide al taller que arme su escena
   * (`onStep`), y recién entonces mide lo que resalta. Oscurece la pantalla
   * con un hueco por destino y muestra una tarjeta con «Paso n de N», la X,
   * Atrás y Siguiente. Esc lo cierra; las flechas avanzan y retroceden; el
   * foco queda en la tarjeta. Mientras está abierto, la aplicación no recibe
   * clics ni atajos.
   */
  interface Props {
    /** Se terminó o se cerró (en los dos casos ya se vio). */
    onClose: () => void;
    /** Arma la escena del paso; el recorrido la espera antes de medir. */
    onStep: (step: TourStep) => Promise<void>;
  }

  let { onClose, onStep }: Props = $props();

  const uid = $props.id();
  /** Aire alrededor de lo resaltado (px). */
  const SPOT_PADDING_PX = 6;
  /** Tamaño de la tarjeta antes de medirla (px). */
  const CARD_FALLBACK = { width: 360, height: 190 };
  /** Lo resaltado puede seguir moviéndose un rato (un panel que entra): se vuelve a medir hasta entonces. */
  const SETTLE_MS = 450;

  interface Spot extends Rect {
    id: string;
  }

  let index = $state(0);
  let spots = $state.raw<Spot[]>([]);
  let viewport = $state({ width: 0, height: 0 });
  let cardWidth = $state(0);
  let cardHeight = $state(0);
  let card = $state<HTMLElement>();
  /** El paso cuya escena se está armando: una respuesta vieja no mide ni mueve el foco. */
  const scenes = new SceneRequests();
  /** La escena del paso a la vista no se pudo armar: la tarjeta lo dice. */
  let sceneFailed = $state(false);
  let settleFrame = 0;

  let step = $derived(TOUR_STEPS[index]);
  let last = $derived(index === TOUR_STEPS.length - 1);
  let at = $derived(placeCard(spots, cardWidth > 0 ? { width: cardWidth, height: cardHeight } : CARD_FALLBACK, viewport));

  function padded(id: string, box: DOMRect): Spot {
    return {
      id,
      left: Math.max(0, box.left - SPOT_PADDING_PX),
      top: Math.max(0, box.top - SPOT_PADDING_PX),
      right: Math.min(viewport.width, box.right + SPOT_PADDING_PX),
      bottom: Math.min(viewport.height, box.bottom + SPOT_PADDING_PX)
    };
  }

  /** Mide lo que se resalta en este paso; lo que no está en pantalla no tiene hueco (sin ninguno, la tarjeta va al centro). */
  function measure() {
    viewport = { width: window.innerWidth, height: window.innerHeight };
    spots = step.targets.flatMap(target => {
      const box = document.querySelector(`[data-tour="${target}"]`)?.getBoundingClientRect();
      return box && box.width > 0 && box.height > 0 ? [padded(target, box)] : [];
    });
  }

  function settle() {
    cancelAnimationFrame(settleFrame);
    const until = performance.now() + SETTLE_MS;
    const frame = () => {
      measure();
      if (performance.now() < until) settleFrame = requestAnimationFrame(frame);
    };
    frame();
  }

  // Cada paso: armar la escena, medir y llevar el foco a «Siguiente». Al cambiar de paso
  // o cerrar el recorrido, la escena en curso se descarta (no mide un componente que ya no está).
  $effect(() => {
    const current = step;
    untrack(() => (sceneFailed = false));
    void scenes.run(
      () => untrack(() => onStep(current)),
      isCurrent =>
        void tick().then(() => {
          if (!isCurrent()) return;
          settle();
          card?.querySelector<HTMLButtonElement>("[data-primary]")?.focus();
        }),
      // El paso se muestra igual (la tarjeta va donde entre y lo dice); el error queda registrado.
      error => {
        sceneFailed = true;
        console.error(`No se pudo armar la escena del paso «${current.id}» del recorrido.`, error);
      }
    );
    return () => scenes.cancel();
  });

  $effect(() => () => cancelAnimationFrame(settleFrame));

  function next() {
    if (last) onClose();
    else index += 1;
  }

  function back() {
    if (index > 0) index -= 1;
  }

  /** Los atajos del recorrido, con el foco donde esté; ninguno llega a la aplicación (Ctrl+Z, Esc del panel…). */
  function key(event: KeyboardEvent) {
    event.stopPropagation();
    if (event.key === "Escape") {
      event.preventDefault();
      onClose();
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      next();
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      back();
    } else if (event.key === "Tab") {
      // El foco queda en la tarjeta.
      const buttons = [...(card?.querySelectorAll<HTMLButtonElement>("button:not([disabled])") ?? [])];
      const position = buttons.indexOf(document.activeElement as HTMLButtonElement);
      const nextIndex = event.shiftKey ? (position <= 0 ? buttons.length - 1 : position - 1) : (position + 1) % buttons.length;
      event.preventDefault();
      buttons[nextIndex]?.focus();
    }
  }
</script>

<!-- Las teclas se atienden en la ventana, antes que nadie: mientras se arma una escena el foco puede estar en otro lado. -->
<svelte:window onresize={measure} onkeydowncapture={key} />

<div class="tour">
  <div class="shield" aria-hidden="true"></div>
  <!-- El foco se queda en «Siguiente» al cambiar de paso: este aviso le dice al lector de pantalla cuál es. -->
  <p class="visually-hidden" aria-live="polite">Paso {index + 1} de {TOUR_STEPS.length}: {step.title}</p>
  <svg class="mask" width={viewport.width} height={viewport.height} aria-hidden="true">
    <defs>
      <mask id="{uid}-holes">
        <rect width="100%" height="100%" fill="white" />
        {#each spots as spot (spot.id)}
          <rect class="hole" x={spot.left} y={spot.top} width={spot.right - spot.left} height={spot.bottom - spot.top} rx="10" fill="black" />
        {/each}
      </mask>
    </defs>
    <rect class="dim" width="100%" height="100%" mask="url(#{uid}-holes)" />
    {#each spots as spot (spot.id)}
      <rect class="hole ring" x={spot.left} y={spot.top} width={spot.right - spot.left} height={spot.bottom - spot.top} rx="10" />
    {/each}
  </svg>

  <div
    bind:this={card}
    class="card"
    role="dialog"
    aria-modal="true"
    aria-labelledby="tour-title"
    aria-describedby="tour-text"
    style:translate={`${at.x}px ${at.y}px`}
    bind:offsetWidth={cardWidth}
    bind:offsetHeight={cardHeight}
  >
    <div class="top">
      <p class="count">Paso {index + 1} de {TOUR_STEPS.length}</p>
      <IconButton label="Cerrar el recorrido" icon={X} size="sm" onclick={onClose} />
    </div>
    <h2 id="tour-title">{step.title}</h2>
    <p id="tour-text">{step.text}</p>
    {#if sceneFailed}
      <p class="scene-failed" role="status">{sceneFailureNote(step.title)}</p>
    {/if}
    <div class="actions">
      <div class="dots" aria-hidden="true">
        {#each TOUR_STEPS as item, position (item.id)}<i class:on={position === index}></i>{/each}
      </div>
      <span class="spacer"></span>
      <Button variant="secondary" size="sm" onclick={back} disabled={index === 0}>Atrás</Button>
      <Button variant="primary" size="sm" onclick={next} data-primary>{last ? "Empezar a diseñar" : "Siguiente"}</Button>
    </div>
  </div>
</div>

<style>
  .tour {
    position: fixed;
    inset: 0;
    z-index: 1000;
  }

  /* Tapa la aplicación: durante el recorrido no recibe clics, salvo lo que el paso pone por encima (la Vista fija, para prender y apagar capas). */
  .shield {
    position: absolute;
    inset: 0;
  }

  .mask {
    position: absolute;
    inset: 0;
    pointer-events: none;
  }

  .dim {
    fill: rgb(24 14 44 / 55%);
  }

  .ring {
    fill: none;
    stroke: var(--primary);
    stroke-width: 3;
  }

  .hole {
    transition:
      x 0.25s ease,
      y 0.25s ease,
      width 0.25s ease,
      height 0.25s ease;
  }

  .card {
    position: absolute;
    top: 0;
    left: 0;
    display: grid;
    gap: var(--space-2);
    width: min(360px, calc(100vw - 24px));
    padding: var(--space-4);
    border-radius: var(--radius-lg);
    background: var(--surface);
    box-shadow: var(--shadow-lg);
    transition: translate 0.25s ease;
  }

  .top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-2);
    margin: calc(-1 * var(--space-1)) calc(-1 * var(--space-2)) 0 0;
  }

  .count {
    margin: 0;
    font-size: var(--text-11);
    font-weight: var(--weight-bold);
    letter-spacing: 0.04em;
    text-transform: uppercase;
    color: var(--primary-strong);
  }

  h2 {
    margin: 0;
    font-size: var(--text-16);
    font-weight: var(--weight-black);
    color: var(--text);
  }

  #tour-text {
    margin: 0;
    font-size: var(--text-13);
    line-height: 1.5;
    color: var(--text-soft);
  }

  .scene-failed {
    margin: 0;
    padding: var(--space-2) var(--space-3);
    border: 1px solid var(--warn-border);
    border-radius: var(--radius-md);
    background: var(--warn-soft);
    font-size: var(--text-12);
    line-height: 1.45;
    color: var(--warn-text);
  }

  .dots {
    display: flex;
    flex: none;
    gap: 4px;
  }

  .dots i {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: var(--border-strong);
  }

  .dots i.on {
    width: 16px;
    border-radius: var(--radius-pill);
    background: var(--primary);
  }

  .actions {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    margin-top: var(--space-1);
  }

  .spacer {
    flex: 1;
  }

  @media (prefers-reduced-motion: reduce) {
    .hole,
    .card {
      transition: none;
    }
  }
</style>
