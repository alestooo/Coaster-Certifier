<script lang="ts">
  import { tick } from "svelte";
  import Button from "../ui/Button.svelte";
  import { TOUR_STEPS, cardPlacement, type Rect } from "../../lib/tour";

  /**
   * Recorrido guiado: oscurece la pantalla, resalta la parte de la que habla
   * cada paso y muestra una tarjeta con Saltar, Atrás y Siguiente. Esc lo
   * cierra; las flechas avanzan y retroceden. Mientras está abierto, la
   * aplicación no recibe clics ni atajos.
   */
  interface Props {
    /** Se terminó o se saltó (en los dos casos ya se vio). */
    onClose: () => void;
  }

  let { onClose }: Props = $props();

  /** Aire alrededor de lo resaltado (px). */
  const SPOT_PADDING_PX = 6;
  /** Tamaño de la tarjeta antes de medirla (px). */
  const CARD_FALLBACK = { width: 340, height: 190 };

  let index = $state(0);
  let target = $state.raw<Rect | null>(null);
  let viewport = $state({ width: 0, height: 0 });
  let cardWidth = $state(0);
  let cardHeight = $state(0);
  let card = $state<HTMLElement>();

  let step = $derived(TOUR_STEPS[index]);
  let last = $derived(index === TOUR_STEPS.length - 1);
  let spot = $derived(
    target
      ? {
          left: Math.max(0, target.left - SPOT_PADDING_PX),
          top: Math.max(0, target.top - SPOT_PADDING_PX),
          right: Math.min(viewport.width, target.right + SPOT_PADDING_PX),
          bottom: Math.min(viewport.height, target.bottom + SPOT_PADDING_PX)
        }
      : null
  );
  let at = $derived(cardPlacement(spot, cardWidth > 0 ? { width: cardWidth, height: cardHeight } : CARD_FALLBACK, viewport));

  /** Mide lo que se resalta en este paso; si no está en pantalla, la tarjeta va al centro. */
  function measure() {
    viewport = { width: window.innerWidth, height: window.innerHeight };
    const element = document.querySelector(`[data-tour="${step.target}"]`);
    const box = element?.getBoundingClientRect();
    target = box && box.width > 0 && box.height > 0 ? { left: box.left, top: box.top, right: box.right, bottom: box.bottom } : null;
  }

  // Cada paso: medir y llevar el foco a «Siguiente».
  $effect(() => {
    void index;
    void tick().then(() => {
      measure();
      card?.querySelector<HTMLButtonElement>("[data-primary]")?.focus();
    });
  });

  function next() {
    if (last) onClose();
    else index += 1;
  }

  function back() {
    if (index > 0) index -= 1;
  }

  /** Los atajos del recorrido; ninguno llega a la aplicación (Ctrl+Z, Esc del panel…). */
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

<svelte:window onresize={measure} />

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="tour" onkeydown={key}>
  <div class="shield" aria-hidden="true"></div>
  {#if spot}
    <div
      class="spot"
      aria-hidden="true"
      style:left={`${spot.left}px`}
      style:top={`${spot.top}px`}
      style:width={`${spot.right - spot.left}px`}
      style:height={`${spot.bottom - spot.top}px`}
    ></div>
  {:else}
    <div class="dim" aria-hidden="true"></div>
  {/if}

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
    <p class="count">Paso {index + 1} de {TOUR_STEPS.length}</p>
    <h2 id="tour-title">{step.title}</h2>
    <p id="tour-text">{step.text}</p>
    <div class="dots" aria-hidden="true">
      {#each TOUR_STEPS as item, position (item.id)}<i class:on={position === index}></i>{/each}
    </div>
    <div class="actions">
      <Button variant="ghost" size="sm" onclick={onClose}>Saltar</Button>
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

  /* Tapa la aplicación: durante el recorrido no recibe clics. */
  .shield {
    position: absolute;
    inset: 0;
  }

  .spot {
    position: absolute;
    border-radius: var(--radius-md);
    box-shadow:
      0 0 0 3px var(--primary),
      0 0 0 100vmax rgb(24 14 44 / 55%);
    pointer-events: none;
    transition:
      left 0.25s ease,
      top 0.25s ease,
      width 0.25s ease,
      height 0.25s ease;
  }

  .dim {
    position: absolute;
    inset: 0;
    background: rgb(24 14 44 / 55%);
  }

  .card {
    position: absolute;
    top: 0;
    left: 0;
    display: grid;
    gap: var(--space-2);
    width: min(340px, calc(100vw - 24px));
    padding: var(--space-4);
    border-radius: var(--radius-lg);
    background: var(--surface);
    box-shadow: var(--shadow-lg);
    transition: translate 0.25s ease;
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

  .dots {
    display: flex;
    gap: 5px;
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
    .spot,
    .card {
      transition: none;
    }
  }
</style>
