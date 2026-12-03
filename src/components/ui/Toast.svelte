<script lang="ts" module>
  /** En curso (con el indicador que gira), listo o algo que falló. */
  export type ToastTone = "progress" | "success" | "error";

  export interface ToastAction {
    label: string;
    run: () => void;
  }

  /** Avisos creados hasta ahora: el número de cada uno dice cuál es más nuevo. */
  let created = 0;
</script>

<script lang="ts">
  import { untrack } from "svelte";
  import { CircleCheck, CircleAlert, X } from "lucide-svelte";
  import Spinner from "./Spinner.svelte";
  import Button from "./Button.svelte";
  import IconButton from "./IconButton.svelte";

  /**
   * El aviso de la app, con un solo estilo para todo: una descarga en curso,
   * lista o fallida, una corrección aplicada, un rechazo. Ícono y color por
   * tono, título, renglones de detalle, una acción y el cierre. Con `duration`
   * se va solo y una línea abajo muestra cuánto le queda; el puntero o el foco
   * adentro la frenan.
   */
  interface Props {
    tone: ToastTone;
    title: string;
    detail?: readonly string[];
    action?: ToastAction;
    /** Si se da, el aviso se puede cerrar (y, con `duration`, se cierra solo). */
    onDismiss?: () => void;
    /** Cuánto dura si no se lo toca (ms); sin esto, queda hasta cerrarlo. */
    duration?: number;
    /**
     * Si lo leen los lectores de pantalla al aparecer (un error, enseguida;
     * lo demás, en una pausa). Sin anuncio cuando otro lugar ya lo dice.
     */
    announce?: boolean;
  }

  let { tone, title, detail = [], action, onDismiss, duration, announce = true }: Props = $props();

  const ICONS = { success: CircleCheck, error: CircleAlert } as const;
  /** Cuándo se creó este aviso: si se apilan en el mismo lugar (teléfono), el más nuevo queda arriba. */
  const order = ++created;
  let role = $derived(announce ? (tone === "error" ? "alert" : "status") : undefined);

  let element: HTMLDivElement;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let remaining = 0;
  let armedAt = 0;
  /** Con el puntero o el foco adentro, la cuenta espera. */
  let paused = $state(false);

  function arm() {
    if (!duration || !onDismiss || timer) return;
    armedAt = performance.now();
    timer = setTimeout(() => {
      timer = null;
      onDismiss?.();
    }, remaining);
    paused = false;
  }

  function hold() {
    if (!timer) return;
    clearTimeout(timer);
    timer = null;
    remaining -= performance.now() - armedAt;
    paused = true;
  }

  /** Sigue la cuenta solo si ni el puntero ni el foco quedan adentro. */
  function release() {
    if (element.matches(":hover") || element.contains(document.activeElement)) return;
    arm();
  }

  function focusLeft(event: FocusEvent) {
    if (event.relatedTarget instanceof Node && element.contains(event.relatedTarget)) return;
    release();
  }

  $effect(() => {
    remaining = duration ?? 0;
    untrack(arm);
    return () => {
      if (timer) clearTimeout(timer);
      timer = null;
    };
  });
</script>

<div
  bind:this={element}
  class="toast {tone}"
  data-tone={tone}
  style:--order={order}
  {role}
  onpointerenter={hold}
  onpointerleave={release}
  onfocusin={hold}
  onfocusout={focusLeft}
>
  <span class="icon" aria-hidden="true">
    {#if tone === "progress"}
      <Spinner size={18} />
    {:else}
      {@const Icon = ICONS[tone]}
      <Icon size={18} />
    {/if}
  </span>
  <div class="text">
    <p class="title">{title}</p>
    {#each detail as line, index (index)}
      <p class="detail">{line}</p>
    {/each}
  </div>
  {#if action}
    <div class="action"><Button size="sm" variant="secondary" onclick={action.run}>{action.label}</Button></div>
  {/if}
  {#if onDismiss}
    <div class="close"><IconButton label="Cerrar aviso" icon={X} size="sm" onclick={onDismiss} /></div>
  {/if}
  {#if duration && onDismiss}
    <span class="countdown" class:paused style:animation-duration={`${duration}ms`} aria-hidden="true"></span>
  {/if}
</div>

<style>
  .toast {
    --tone: var(--primary);
    --tone-soft: var(--primary-soft);
    /* De dónde entra: desde el costado, como una notificación (en el teléfono, desde arriba). */
    --enter-from: 12px 0;

    position: relative;
    z-index: var(--order);
    display: grid;
    grid-template-columns: auto minmax(0, 1fr) auto;
    grid-template-areas:
      "icon text close"
      ". action .";
    align-items: start;
    column-gap: var(--space-2);
    padding: var(--space-2) var(--space-2) var(--space-2) var(--space-3);
    overflow: hidden;
    border: 1px solid var(--border);
    border-radius: var(--radius-md);
    background: var(--surface);
    box-shadow: var(--shadow);
    color: var(--text);
    font-size: var(--text-13);
    animation: enter 160ms ease-out;
  }

  /* Con el foco adentro (con el teclado), sube sobre los demás: lo enfocado siempre se ve. */
  .toast:focus-within {
    z-index: calc(var(--order) + 1000000);
  }

  .success {
    --tone: var(--success);
    --tone-soft: var(--success-soft);
  }

  .error {
    --tone: var(--danger);
    --tone-soft: var(--danger-soft);
    border-color: var(--danger-border);
  }

  .icon {
    grid-area: icon;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 28px;
    height: 28px;
    border-radius: var(--radius-pill);
    background: var(--tone-soft);
    color: var(--tone);
  }

  .text {
    grid-area: text;
    align-self: center;
    min-width: 0;
  }

  .title,
  .detail {
    margin: 0;
    overflow-wrap: anywhere;
  }

  .title {
    font-weight: var(--weight-bold);
  }

  .detail {
    margin-top: 2px;
    color: var(--muted);
    font-size: var(--text-12);
    font-weight: var(--weight-regular);
  }

  /* La acción va debajo del texto: el texto usa todo el ancho y no se corta en dos renglones. */
  .action {
    grid-area: action;
    margin-top: var(--space-1);
  }

  .close {
    grid-area: close;
  }

  /* Cuánto le queda al aviso: se vacía de derecha a izquierda. */
  .countdown {
    position: absolute;
    inset: auto 0 0;
    height: 3px;
    background: var(--tone);
    opacity: 0.55;
    transform-origin: left;
    animation-name: countdown;
    animation-timing-function: linear;
    animation-fill-mode: forwards;
  }

  .countdown.paused {
    animation-play-state: paused;
  }

  @keyframes countdown {
    to {
      scale: 0 1;
    }
  }

  @keyframes enter {
    from {
      opacity: 0;
      translate: var(--enter-from);
    }
  }

  /*
   * Teléfono: una sola fila del alto de los controles del lienzo, que cabe en
   * la franja de arriba que el encuadre deja sin pista. El título ocupa hasta
   * dos renglones; el detalle queda solo para los lectores de pantalla.
   */
  @media (max-width: 700px) {
    .toast {
      /* Junto a «Vista»: desde el costado pasaría por encima del botón. */
      --enter-from: 0 -6px;

      grid-template-columns: auto minmax(0, 1fr) auto auto;
      grid-template-areas: "icon text action close";
      align-items: center;
      column-gap: var(--space-2);
      box-sizing: border-box;
      height: var(--canvas-control);
      padding: 0 var(--space-1) 0 var(--space-2);
    }

    .icon {
      width: 26px;
      height: 26px;
    }

    .title {
      display: -webkit-box;
      -webkit-box-orient: vertical;
      -webkit-line-clamp: 2;
      line-clamp: 2;
      overflow: hidden;
      font-size: var(--text-12);
      line-height: 1.25;
    }

    .detail {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip-path: inset(50%);
      white-space: nowrap;
    }

    .action,
    .close {
      margin: 0;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .toast {
      animation: none;
    }

    .countdown {
      display: none;
    }
  }
</style>
