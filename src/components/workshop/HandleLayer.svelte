<script lang="ts">
  import { tick } from "svelte";
  import NumberField from "../ui/NumberField.svelte";
  import ReadoutCard from "./ReadoutCard.svelte";
  import { canHover, isKeyboardFocus } from "../../lib/ui/hover-intent";
  import type { PointReading, PointHandle } from "../../lib/point-readout";
  import Sym from "../ui/Sym.svelte";
  import { letterName } from "../../lib/point-legend";
  import { onPointerRelease } from "../../lib/pointer-release";
  import { isDrag } from "../../lib/drag-intent";
  import { proposeDrag, proposeValue, handleText, type Handle, type HandleId, type DragProposal, type DragStart } from "../../lib/handles";
  import { fieldByKey, fieldLimits, limitsOf } from "../../lib/field-definitions";
  import type { Camera } from "../../ui/renderer/camera.js";
  import type { AreaId } from "../../lib/audit";
  import type { SimulationConfig } from "../../lib/types";

  interface MarkerBadge {
    label: string;
    x: number;
    y: number;
    /** Sobre la vía en lugar de encima del punto (cuando ahí ya hay una manija). */
    raised?: boolean;
  }

  interface Props {
    camera: Camera;
    handles: Handle[];
    markers: MarkerBadge[];
    selectedArea: AreaId | null;
    /** Durante la reproducción solo quedan las letras, sin manijas. */
    hidden: boolean;
    config: SimulationConfig;
    /** Empieza o termina el gesto; al terminar, `moved` dice si fue un arrastre o un clic. */
    onDragState: (dragging: boolean, moved?: boolean) => void;
    onPatch: (patch: Partial<SimulationConfig>) => void;
    onSelect: (area: AreaId) => void;
    /** Lectura de v, g y N de una manija; null cuando no hay dictamen vigente o se está editando. */
    reading?: ((handle: PointHandle) => PointReading) | null;
    /** Cuánto tapa la hoja del panel (teléfono) la parte de abajo del lienzo (px). */
    bottomCover?: number;
  }

  let { camera, handles, markers, selectedArea, hidden, config, onDragState, onPatch, onSelect, reading = null, bottomCover = 0 }: Props = $props();

  /** Distancia de la lectura a la manija (px): medio ancho de la manija más un respiro. */
  const READOUT_CLEARANCE_PX = 16;
  /** La etiqueta del valor va 20 px arriba del punto (ver `.label`). */
  const LABEL_LIFT_PX = 20;
  const uid = $props.id();
  const readoutId = `${uid}-readout`;

  /** Multiplicador del paso con Shift o Re Pág / Av Pág. */
  const BIG_STEP = 10;
  const KEY_DIRECTIONS: Record<string, number> = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1, PageUp: BIG_STEP, PageDown: -BIG_STEP };

  let layer: HTMLDivElement;
  let active = $state<HandleId | null>(null);
  /** Manija y puntero al empezar el arrastre (referencia de las manijas relativas, como R). */
  let dragStart: DragStart | null = null;
  /** Dónde se apretó (pantalla) y si el gesto ya pasó a ser un arrastre (ver `isDrag`). */
  let pressAt: { x: number; y: number; pointerType: string } | null = null;
  let dragged = false;
  let focused = $state<HandleId | null>(null);
  let editing = $state<HandleId | null>(null);
  /** Última propuesta, con la manija a la que pertenece: su motivo se muestra hasta la próxima interacción. */
  let proposal = $state.raw<(DragProposal & { id: HandleId }) | null>(null);

  let visible = $derived(hidden ? [] : handles.filter(handle => handle.primary || handle.area === selectedArea || handle.id === active));
  let letters = $derived(new Set(visible.map(handle => handle.letter).filter(Boolean)));
  let badges = $derived(markers.filter(marker => !letters.has(marker.label)));
  let labelled = $derived(visible.find(handle => handle.id === (active ?? editing ?? focused)) ?? null);
  let text = $derived(labelled ? handleText(labelled, labelled.value, config) : null);
  let guides = $derived(guideShapes());

  /** Manija con el mouse encima o con el foco del teclado. */
  let pointed = $state<HandleId | null>(null);
  let labelWidth = $state(0);
  let labelHeight = $state(0);
  /** Mientras se arrastra o se escribe un valor, la lectura no aparece. */
  let readoutHandle = $derived(reading && !active && !editing ? (visible.find(handle => handle.id === pointed) ?? null) : null);
  let readout = $derived(readoutHandle && reading ? reading(readoutHandle) : null);
  let readoutAvoid = $derived(labelBox());

  /** Caja de la etiqueta del valor, si se ve: la lectura no la tapa. */
  function labelBox() {
    if (!labelled || !text || editing === labelled.id || labelWidth === 0) return [];
    const x = camera.toX(labelled.x);
    const y = camera.toY(labelled.y);
    return [{ left: x - labelWidth / 2, right: x + labelWidth / 2, top: y - LABEL_LIFT_PX - labelHeight, bottom: y - LABEL_LIFT_PX }];
  }

  function point(event: PointerEvent, id: HandleId) {
    if (canHover(event)) pointed = id;
  }

  function unpoint(id: HandleId) {
    if (pointed === id) pointed = null;
  }

  /** Posición en pantalla para la propiedad `transform`. */
  function at(x: number, y: number) {
    return `translate(${camera.toX(x)}px, ${camera.toY(y)}px)`;
  }

  /**
   * Posición para la propiedad `translate`: se compone después de `rotate`
   * y `scale`, así las manijas giradas (rombos) no se desplazan al girar.
   */
  function place(x: number, y: number) {
    return `${camera.toX(x)}px ${camera.toY(y)}px`;
  }

  function fresh(id: HandleId): Handle | undefined {
    return handles.find(handle => handle.id === id);
  }

  function pointerWorld(event: PointerEvent) {
    const rect = layer.getBoundingClientRect();
    return { x: camera.fromX(event.clientX - rect.left), y: camera.fromY(event.clientY - rect.top) };
  }

  function apply(id: HandleId, next: DragProposal) {
    proposal = { ...next, id };
    onPatch(next.patch);
  }

  async function refocus(id: HandleId) {
    await tick();
    layer.querySelector<HTMLElement>(`[data-handle="${id}"]`)?.focus();
  }

  /** Deja de escuchar en la ventana el fin del gesto (ver `onPointerRelease`). */
  let stopRelease: (() => void) | null = null;

  function start(event: PointerEvent, handle: Handle) {
    if (event.button !== 0) return;

    event.preventDefault();
    event.stopPropagation();
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    (event.currentTarget as HTMLElement).focus();
    active = handle.id;
    dragStart = { handle, point: pointerWorld(event) };
    pressAt = { x: event.clientX, y: event.clientY, pointerType: event.pointerType };
    dragged = false;
    proposal = null;
    // Si la manija desaparece en pleno gesto, soltar en cualquier lado lo termina igual.
    stopRelease = onPointerRelease(window, () => end(handle.id));
    onDragState(true);
  }

  function move(event: PointerEvent, id: HandleId) {
    if (active !== id) return;
    // Hasta pasar el umbral es un clic: el temblor no mueve la manija.
    if (!dragged && pressAt && !isDrag(pressAt, { x: event.clientX, y: event.clientY })) return;
    dragged = true;

    const handle = fresh(id);
    if (handle) apply(id, proposeDrag(handle, pointerWorld(event), config, dragStart ?? undefined));
  }

  function end(id: HandleId) {
    if (active !== id) return;

    const handle = fresh(id);
    stopRelease?.();
    stopRelease = null;
    active = null;
    dragStart = null;
    pressAt = null;
    onDragState(false, dragged);
    // Soltar un arrastre no abre el panel: eso es de un clic.
    if (handle && !dragged) onSelect(handle.area);
    dragged = false;
  }

  function key(event: KeyboardEvent, handle: Handle) {
    if (event.key === "Enter") {
      event.preventDefault();
      editing = handle.id;
      return;
    }

    const direction = KEY_DIRECTIONS[event.key];
    if (!direction) return;

    event.preventDefault();
    const step = fieldByKey(handle.key)?.step ?? 0.1;
    const multiplier = event.shiftKey ? BIG_STEP : 1;
    apply(handle.id, proposeValue(handle, handle.value + direction * multiplier * step, config));
  }

  function commitTyped(id: HandleId, value: number) {
    const handle = fresh(id);
    if (handle) apply(id, proposeValue(handle, value, config));
    closeTyped(id, true);
  }

  /** Cierra la edición escrita; el foco vuelve a la manija solo si no se fue a otro lado. */
  function closeTyped(id: HandleId, returnFocus: boolean) {
    if (editing !== id) return;
    editing = null;
    if (returnFocus) refocus(id);
  }

  /**
   * Enter y Esc siempre cierran, aunque no haya nada que confirmar (el mismo
   * valor o uno ilegible). Esc se toma al bajar: el campo no lo deja subir.
   */
  function typedKeydown(event: KeyboardEvent, id: HandleId) {
    if (event.key === "Enter" || event.key === "Escape") closeTyped(id, true);
  }

  /** Guía de la flecha de v₀ cuando la salida está elegida (px). Las del loop y la colina están en ElementLayer. */
  function guideShapes() {
    if (hidden) return { arrow: null };

    const speed = fresh("speed");
    const arrow =
      selectedArea === "start" && speed?.anchor && speed.value > 0
        ? { x1: camera.toX(speed.anchor.x), y1: camera.toY(speed.anchor.y), x2: camera.toX(speed.x), y2: camera.toY(speed.y) }
        : null;

    return { arrow };
  }
</script>

<div class="handles" bind:this={layer}>
  <svg class="guides" aria-hidden="true">
    <defs>
      <marker id="speed-head" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
        <path d="M0 0 L10 5 L0 10 z" style:fill="var(--handle)" />
      </marker>
    </defs>
    {#if guides.arrow}
      <line x1={guides.arrow.x1} y1={guides.arrow.y1} x2={guides.arrow.x2} y2={guides.arrow.y2} class="arrow" marker-end="url(#speed-head)" />
    {/if}
  </svg>

  {#each badges as marker (marker.label)}
    <span class="badge" class:raised={marker.raised} style:transform={at(marker.x, marker.y)} role="img" aria-label={`${marker.label}: ${letterName(marker.label)}`} title={`${marker.label}: ${letterName(marker.label)}`}>{marker.label}</span>
  {/each}

  {#each visible as handle (handle.id)}
    {@const limits = fieldLimits(handle.key, config)}
    {@const label = handleText(handle, handle.value, config).label}
    <button
      type="button"
      class="handle axis-{handle.axis}"
      class:primary={handle.primary}
      class:selected={handle.area === selectedArea}
      class:active={active === handle.id}
      data-handle={handle.id}
      style:translate={place(handle.x, handle.y)}
      role="slider"
      aria-label={handle.name}
      aria-valuemin={limits[0]}
      aria-valuemax={limits[1]}
      aria-valuenow={handle.value}
      aria-valuetext={label}
      aria-orientation={handle.axis === "y" ? "vertical" : "horizontal"}
      title={handle.letter && readoutHandle?.id !== handle.id ? `${handle.letter}: ${letterName(handle.letter)}` : undefined}
      aria-describedby={readoutHandle?.id === handle.id ? readoutId : undefined}
      onpointerdown={event => start(event, handle)}
      onpointermove={event => move(event, handle.id)}
      onpointerup={() => end(handle.id)}
      onpointercancel={() => end(handle.id)}
      onlostpointercapture={() => end(handle.id)}
      onpointerenter={event => point(event, handle.id)}
      onpointerleave={() => unpoint(handle.id)}
      onkeydown={event => key(event, handle)}
      onfocus={event => {
        focused = handle.id;
        if (isKeyboardFocus(event)) pointed = handle.id;
      }}
      onblur={() => {
        if (focused === handle.id) focused = null;
        unpoint(handle.id);
      }}
      ondblclick={() => (editing = handle.id)}
    >
      {#if handle.letter}<span>{handle.letter}</span>{/if}
    </button>

    {#if editing === handle.id}
      <!-- Al salir se cierra: con Enter o Esc el foco vuelve a la manija; con un clic en otro campo, queda ahí. -->
      <!-- svelte-ignore a11y_no_static_element_interactions -->
      <div
        class="typed"
        style:transform={at(handle.x, handle.y)}
        onfocusout={event => closeTyped(handle.id, event.relatedTarget === null)}
        onkeydowncapture={event => typedKeydown(event, handle.id)}
      >
        <NumberField
          value={handle.value}
          step={fieldByKey(handle.key)?.step ?? 0.1}
          unit={fieldByKey(handle.key)?.unit ?? ""}
          label={`${handle.name}: escribí el valor`}
          autofocus
          onCommit={value => commitTyped(handle.id, value)}
        />
      </div>
    {/if}
  {/each}

  {#if labelled && text && editing !== labelled.id}
    <div class="label" style:transform={at(labelled.x, labelled.y)} role="presentation" bind:offsetWidth={labelWidth} bind:offsetHeight={labelHeight}>
      <strong>{#if text.symbol}<Sym symbol={text.symbol} spoken={text.label} /><span aria-hidden="true"> = {text.value}</span>{:else}{text.value}{/if}</strong>
      {#if text.detail}<span>{text.detail}</span>{/if}
      {#if proposal?.limited && proposal.id === labelled.id}
        <em>{proposal.reason ?? "Se ajustó al límite permitido."}</em>
      {/if}
    </div>
  {/if}

  {#if readoutHandle && readout}
    <ReadoutCard
      id={readoutId}
      at={{ x: camera.toX(readoutHandle.x), y: camera.toY(readoutHandle.y) }}
      canvas={{ width: camera.width, height: Math.max(0, camera.height - bottomCover) }}
      avoid={readoutAvoid}
      clearance={READOUT_CLEARANCE_PX}
      title={readout.title}
      lines={readout.lines}
    />
  {/if}
</div>

<style>
  .handles {
    position: absolute;
    inset: 0;
    pointer-events: none;
    overflow: hidden;
  }

  .guides {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    overflow: visible;
  }

  .guide {
    fill: none;
    stroke: var(--handle);
    stroke-width: 1.6;
    stroke-dasharray: 5 4;
  }

  .guide.thin {
    stroke-width: 1.2;
  }

  .guide-dot {
    fill: var(--handle);
  }

  .arrow {
    stroke: var(--handle);
    stroke-width: 3;
    stroke-linecap: round;
  }

  .badge,
  .handle,
  .typed,
  .label {
    position: absolute;
    top: 0;
    left: 0;
  }

  .badge {
    pointer-events: auto;
    cursor: help;
    display: grid;
    place-items: center;
    width: 20px;
    height: 20px;
    margin: -10px 0 0 -10px;
    border: 2px solid white;
    border-radius: 50%;
    background: var(--primary-strong);
    color: white;
    font-size: 10px;
    font-weight: 900;
    box-shadow: 0 2px 6px rgb(40 20 70 / 25%);
  }

  .handle {
    display: grid;
    place-items: center;
    width: 14px;
    height: 14px;
    margin: -7px 0 0 -7px;
    padding: 0;
    border: 2.5px solid var(--handle);
    border-radius: 3px;
    background: white;
    color: var(--primary-strong);
    font: inherit;
    font-size: 10.5px;
    font-weight: 900;
    pointer-events: auto;
    touch-action: none;
    box-shadow: 0 2px 6px rgb(40 20 70 / 25%);
    transition: background 0.12s, scale 0.12s, box-shadow 0.12s;
    rotate: 45deg;
  }

  .handle > span {
    rotate: -45deg;
  }

  /* Área de captura generosa para el dedo sin agrandar el dibujo. */
  .handle::before {
    content: "";
    position: absolute;
    inset: -10px;
    border-radius: 50%;
  }

  .handle.primary {
    width: 22px;
    height: 22px;
    margin: -11px 0 0 -11px;
    border-color: var(--primary);
    border-radius: 50%;
    rotate: 0deg;
  }

  .handle.primary > span {
    rotate: 0deg;
  }

  .axis-y {
    cursor: ns-resize;
  }

  .axis-x {
    cursor: ew-resize;
  }

  .axis-tangent {
    cursor: move;
  }

  .handle:hover,
  .handle:focus-visible {
    scale: 1.18;
    outline: none;
    box-shadow: 0 0 0 4px rgb(122 75 198 / 22%), 0 2px 6px rgb(40 20 70 / 25%);
  }

  .handle.selected {
    background: var(--primary-soft);
  }

  .handle.active {
    scale: 1.22;
    background: var(--primary);
    color: white;
  }

  .handle:not(.primary).active {
    background: var(--handle);
  }

  .typed {
    margin: -50px 0 0 -48px;
    padding: var(--space-1);
    border-radius: var(--radius-md);
    background: var(--surface);
    pointer-events: auto;
    box-shadow: var(--shadow-lg);
  }

  .label {
    display: grid;
    gap: 1px;
    width: max-content;
    max-width: 260px;
    padding: 6px 10px;
    border-radius: 10px;
    background: var(--tooltip-bg);
    color: white;
    font-size: 11.5px;
    line-height: 1.35;
    translate: -50% calc(-100% - 20px);
    pointer-events: none;
    box-shadow: var(--shadow);
  }

  .label strong {
    font-size: 13px;
    font-weight: 900;
    font-variant-numeric: tabular-nums;
  }

  .label span {
    color: rgb(255 255 255 / 78%);
  }

  .label em {
    font-style: normal;
    font-weight: 800;
    color: var(--tooltip-accent);
  }

  @media (prefers-reduced-motion: reduce) {
    .handle {
      transition: none;
    }
  }

  /* En el personalizado B, C y D caen sobre un punto editable: la letra va arriba, sin taparlo. */
  .badge.raised {
    margin-top: -32px;
  }
</style>
