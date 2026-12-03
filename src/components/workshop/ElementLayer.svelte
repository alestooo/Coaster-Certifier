<script lang="ts">
  import { tick, untrack } from "svelte";
  import ElementActions from "./ElementActions.svelte";
  import {
    proposeElementHandle,
    moveElement,
    setPointLoop,
    setHill,
    setZone,
    removeElement,
    elementExtent,
    type ElementHandle,
    type ElementDragStart,
    type TrackEdit
  } from "../../lib/track-edit";
  import { loopHandleLayout, type ScreenPoint } from "../../lib/loop-handle-layout";
  import { menuPlacement, type Box } from "../../lib/toolbar-placement";
  import { onPointerRelease } from "../../lib/pointer-release";
  import { isDrag } from "../../lib/drag-intent";
  import { formatStepped, formatValue } from "../../lib/value-format";
  import { POSITION, HEIGHT, LENGTH, END } from "../../lib/element-values";
  import { letterName } from "../../lib/point-legend";
  import Sym from "../ui/Sym.svelte";
  import ReadoutCard from "./ReadoutCard.svelte";
  import { canHover, isKeyboardFocus } from "../../lib/ui/hover-intent";
  import type { PointReading, PointHandle } from "../../lib/point-readout";
  import type { Camera } from "../../ui/renderer/camera.js";
  import type { SimulationConfig, TrackElement } from "../../lib/types";
  import type { Handle } from "../../lib/handles";

  /**
   * Manijas de los elementos del trazado sobre el lienzo, en cualquier
   * trazado: puntos y crestas en 2D, cima y radio del loop, radio de la
   * cresta y E (solo la recta final). Con un elemento elegido aparece su
   * menú vertical a su costado: agregar punto o colina, poner o quitar el loop, borrar.
   */
  interface Props {
    camera: Camera;
    handles: ElementHandle[];
    config: SimulationConfig;
    selected: number | null;
    hidden: boolean;
    /** Empieza o termina el gesto; al terminar, `moved` dice si fue un arrastre o un clic. */
    onDragState: (dragging: boolean, moved?: boolean) => void;
    /** `step`: una acción discreta (agregar, borrar, loop) que es un paso de deshacer propio. */
    onTrack: (track: TrackElement[], step?: boolean) => void;
    onSelect: (index: number | null) => void;
    /** Cuánto tapa la hoja del panel (teléfono) la parte de abajo del lienzo (px): el menú no va ahí. */
    bottomCover?: number;
    /** Lectura de v, g y N de una manija; null cuando no hay dictamen vigente o se está editando. */
    reading?: ((handle: PointHandle) => PointReading) | null;
    /** Manijas de la otra capa (A, la flecha de v₀ y F), donde se dibujan: el menú tampoco las tapa. */
    fixedHandles?: readonly Handle[];
  }

  let { camera, handles, config, selected, hidden, onDragState, onTrack, onSelect, bottomCover = 0, reading = null, fixedHandles = [] }: Props = $props();

  /** Distancia de la lectura a la manija (px): la misma que guarda el menú. */
  const READOUT_CLEARANCE_PX = 16;
  const uid = $props.id();
  const readoutId = `${uid}-readout`;

  /** Paso del teclado en metros (Shift: ×10). */
  const KEY_STEP_M = 1;
  const BIG_STEP = 10;
  const KEY_MOVES: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] };
  /** Pasos de las manijas de un eje: h_L de a 0,5 m, R de a 0,25 m, ρ_c de a 1 m y E de a 1 m. */
  const AXIS_STEP = { loopTop: 0.5, loopRadius: 0.25, hillRadius: 1, end: 1, zoneEnd: 1 } as const;
  /** Como en cualquier slider: arriba o a la derecha sube; abajo o a la izquierda baja. */
  const AXIS_DIRECTION: Record<string, number> = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1 };
  /** Medio ancho de una manija más un respiro: el menú no se acerca más que esto (px). */
  const HANDLE_CLEARANCE_PX = 16;
  /** Alrededor de A también está la flecha de v₀ (px). */
  const START_CLEARANCE_PX = 30;
  /** Altura mínima que se pide con el teclado: 0 significaría quitar el loop. */
  const KEY_MIN_LOOP_HEIGHT_M = 0.01;

  let layer: HTMLDivElement;
  let active = $state<string | null>(null);
  /** Corrimiento de la manija de la cima respecto de la cima al apretarla (ver `loopHandleLayout`). */
  let heldGap = $state(0);
  let edit = $state.raw<(TrackEdit & { id: string; index: number }) | null>(null);
  let toolbarWidth = $state(0);
  let toolbarHeight = $state(0);

  let shown = $derived(hidden ? [] : handles);
  /** Manijas que se arrastran en 2D: puntos, crestas de colina e inicios de zona. */
  let free = $derived(shown.filter(handle => handle.kind === "point" || handle.kind === "hillCrest" || handle.kind === "zoneStart"));
  let loopTops = $derived(shown.filter(handle => handle.kind === "loopTop"));
  /** E y el fin de cada zona (su largo): se mueven en horizontal. */
  let ends = $derived(shown.filter(handle => handle.kind === "end" || handle.kind === "zoneEnd"));
  /** El radio del loop y el de la cresta aparecen con su elemento elegido. */
  let secondary = $derived(shown.filter(handle => (handle.kind === "loopRadius" || handle.kind === "hillRadius") && handle.index === selected));
  let selectedElement = $derived(selected === null ? null : (config.track[selected] ?? null));
  let anchor = $derived(
    shown.find(handle => handle.index === selected && (handle.kind === "point" || handle.kind === "hillCrest" || handle.kind === "zoneStart" || handle.kind === "end")) ??
      shown.find(handle => handle.index === selected && handle.kind === "zoneEnd") ??
      null
  );
  let selectedLoop = $derived(selectedElement?.type === "point" ? (selectedElement.loop ?? null) : null);
  /**
   * La manija recién soltada después de un arrastre recortado: sin menú (ver
   * `menuHeld`), el motivo del recorte queda junto a ella hasta el próximo gesto.
   */
  let released = $state<string | null>(null);
  let labelled = $derived(handles.find(handle => handle.id === (active ?? released)) ?? null);
  /** El motivo de un recorte solo se muestra para el elemento al que corresponde. */
  let reason = $derived(edit && edit.index === selected ? edit.reason : null);
  /** Dónde se dibujan la cima y el radio de cada loop (apartados de su base si el loop se ve chico). */
  let loopLayouts = $derived.by(() => {
    const layouts = new Map<number, { top: ScreenPoint; radius: ScreenPoint }>();

    for (const top of loopTops) {
      const base = free.find(handle => handle.kind === "point" && handle.index === top.index);
      const element = config.track[top.index];
      const radius = element?.type === "point" ? (element.loop?.topRadius ?? 0) : 0;
      if (!base) continue;
      const at = (point: { x: number; y: number }) => ({ x: camera.toX(point.x), y: camera.toY(point.y) });
      layouts.set(top.index, loopHandleLayout(at(base), at(top), radius * camera.scale, active === top.id ? heldGap : undefined));
    }

    return layouts;
  });
  /**
   * El menú vertical: al costado de la caja del elemento (su ancho con loop o
   * laderas y todas sus manijas), sin taparla ni tapar las manijas de los
   * demás (ver `menuPlacement`).
   */
  let toolbarAt = $derived.by(() => {
    if (!anchor || selected === null || !selectedElement) return null;

    const pointY = camera.toY(anchor.y);
    const [left, right] = elementExtent(selectedElement);
    const box: Box = { left: camera.toX(left), right: camera.toX(right), top: pointY, bottom: pointY };
    for (const handle of shown.filter(item => item.index === selected)) {
      const at = screenOf(handle);
      box.left = Math.min(box.left, at.x - HANDLE_CLEARANCE_PX);
      box.right = Math.max(box.right, at.x + HANDLE_CLEARANCE_PX);
      box.top = Math.min(box.top, at.y - HANDLE_CLEARANCE_PX);
      box.bottom = Math.max(box.bottom, at.y + HANDLE_CLEARANCE_PX);
    }
    // El loop entero, aunque su cima no tenga manija visible.
    if (selectedLoop) box.top = Math.min(box.top, camera.toY(anchor.y + selectedLoop.height) - HANDLE_CLEARANCE_PX);

    // Las manijas de los demás elementos tampoco se tapan: tienen que poder tocarse con el menú abierto.
    // A (con su flecha de v₀) y F son de la otra capa de manijas: se agregan donde esa capa las dibuja.
    const around = (at: ScreenPoint, reach = HANDLE_CLEARANCE_PX) => ({ left: at.x - reach, right: at.x + reach, top: at.y - reach, bottom: at.y + reach });
    const obstacles = [
      ...shown.filter(item => item.index !== selected).map(item => around(screenOf(item))),
      ...fixedHandles.map(item => around({ x: camera.toX(item.x), y: camera.toY(item.y) }, item.id === "start" ? START_CLEARANCE_PX : HANDLE_CLEARANCE_PX))
    ];

    // En el teléfono, la hoja del panel tapa la parte de abajo del lienzo: el menú va en lo que se ve.
    const canvas = { width: camera.width, height: Math.max(0, camera.height - bottomCover) };
    return menuPlacement(box, pointY, { width: toolbarWidth, height: toolbarHeight }, canvas, obstacles);
  });

  /** Manija con el mouse encima o con el foco del teclado. */
  let pointed = $state<string | null>(null);
  /** Mientras se arrastra, la lectura no aparece. */
  let readoutHandle = $derived(reading && !active ? (shown.find(handle => handle.id === pointed) ?? null) : null);
  let readout = $derived(readoutHandle && reading ? reading(readoutHandle) : null);
  /**
   * Después de arrastrar una manija, el menú no aparece solo: vuelve con el
   * próximo clic (o Enter) en una manija, o cuando cambia el elemento elegido.
   */
  let menuHeld = $state(false);
  let toolbarShown = $derived(!!(selectedElement && anchor && toolbarAt && !active && !menuHeld && selected !== null));
  /** El menú del elemento, si se ve: la lectura no lo tapa. */
  let readoutAvoid = $derived(
    toolbarShown && toolbarAt ? [{ left: toolbarAt.x, top: toolbarAt.y, right: toolbarAt.x + toolbarWidth, bottom: toolbarAt.y + toolbarHeight }] : []
  );

  function point(event: PointerEvent, id: string) {
    if (canHover(event)) pointed = id;
  }

  function unpoint(id: string) {
    if (pointed === id) pointed = null;
  }

  function focusPoint(event: FocusEvent, id: string) {
    if (isKeyboardFocus(event)) pointed = id;
  }

  /** Nombre del punto, sin los gestos (están en «Atajos de teclado»); mientras se ve la lectura, ninguno. */
  function titleOf(handle: ElementHandle): string | undefined {
    if (!handle.letter || readoutHandle?.id === handle.id) return undefined;
    return `${handle.letter}: ${letterName(handle.letter)}`;
  }

  // Elegir otro elemento descarta el motivo del anterior.
  $effect(() => {
    const current = selected;
    untrack(() => {
      if (edit && edit.index !== current) edit = null;
    });
  });

  function place(x: number, y: number) {
    return `${camera.toX(x)}px ${camera.toY(y)}px`;
  }

  /** Dónde se dibuja una manija (px): la cima y el radio del loop, donde los aparta su disposición. */
  function screenOf(handle: ElementHandle): ScreenPoint {
    const layout = handle.kind === "loopTop" || handle.kind === "loopRadius" ? loopLayouts.get(handle.index) : undefined;
    if (layout) return handle.kind === "loopTop" ? layout.top : layout.radius;
    return { x: camera.toX(handle.x), y: camera.toY(handle.y) };
  }

  function placeHandle(handle: ElementHandle) {
    const at = screenOf(handle);
    return `${at.x}px ${at.y}px`;
  }

  function world(event: PointerEvent) {
    const rect = layer.getBoundingClientRect();
    return { x: camera.fromX(event.clientX - rect.left), y: camera.fromY(event.clientY - rect.top) };
  }

  function apply(id: string, index: number, next: TrackEdit, step = false) {
    edit = { ...next, id, index };
    onTrack(next.track, step);
  }

  /** Manija y puntero al empezar el arrastre (referencia de los radios). */
  let dragStart: ElementDragStart | null = null;
  /** Dónde se apretó (pantalla) y si el gesto ya pasó a ser un arrastre (ver `isDrag`). */
  let pressAt: { x: number; y: number; pointerType: string } | null = null;
  let dragged = false;
  /** Deja de escuchar en la ventana el fin del gesto (ver `onPointerRelease`). */
  let stopRelease: (() => void) | null = null;

  function start(event: PointerEvent, handle: ElementHandle) {
    if (event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    (event.currentTarget as HTMLElement).focus();
    const shownTop = handle.kind === "loopTop" ? loopLayouts.get(handle.index)?.top : undefined;
    heldGap = shownTop ? shownTop.y - camera.toY(handle.y) : 0;
    active = handle.id;
    dragStart = { handle, point: world(event) };
    pressAt = { x: event.clientX, y: event.clientY, pointerType: event.pointerType };
    dragged = false;
    released = null;
    edit = null;
    // Si la manija desaparece en pleno gesto (deshacer, reproducir), soltar en cualquier lado lo termina igual.
    stopRelease = onPointerRelease(window, () => end(handle.id));
    onDragState(true);
  }

  function move(event: PointerEvent, id: string) {
    if (active !== id) return;
    // Hasta pasar el umbral es un clic: el temblor no mueve el elemento.
    if (!dragged && pressAt && !isDrag(pressAt, { x: event.clientX, y: event.clientY })) return;
    dragged = true;
    const handle = handles.find(candidate => candidate.id === id);
    if (handle) apply(id, handle.index, proposeElementHandle(config, handle, world(event), dragStart ?? undefined));
  }

  function end(id: string) {
    if (active !== id) return;
    const handle = handles.find(candidate => candidate.id === id);
    stopRelease?.();
    stopRelease = null;
    active = null;
    dragStart = null;
    pressAt = null;
    onDragState(false, dragged);
    // Soltar un arrastre no elige ni abre el menú: eso es de un clic.
    if (dragged) {
      menuHeld = true;
      released = edit?.id === id && edit.reason ? id : null;
    } else if (handle) choose(handle.index);
    dragged = false;
  }

  /** Elegir con un clic o con el teclado muestra el menú del elemento. */
  function choose(index: number) {
    menuHeld = false;
    onSelect(index);
  }

  // Otro elemento elegido (o ninguno): el menú vuelve a mostrarse.
  $effect(() => {
    void selected;
    untrack(() => {
      menuHeld = false;
      released = null;
    });
  });

  // El motivo de un arrastre recortado se va con lo próximo que se haga (un clic, una tecla).
  $effect(() => {
    if (released === null) return;
    const clear = () => (released = null);
    window.addEventListener("pointerdown", clear, true);
    window.addEventListener("keydown", clear, true);
    return () => {
      window.removeEventListener("pointerdown", clear, true);
      window.removeEventListener("keydown", clear, true);
    };
  });

  async function refocus(id: string) {
    await tick();
    layer.querySelector<HTMLElement>(`[data-handle="${id}"]`)?.focus();
  }

  /** Teclado de las manijas 2D: flechas mueven 1 m (Shift: 10 m), Enter elige, Supr borra. */
  function freeKey(event: KeyboardEvent, handle: ElementHandle) {
    if (event.key === "Enter") {
      event.preventDefault();
      choose(handle.index);
      return;
    }

    if (event.key === "Delete" || event.key === "Backspace") {
      event.preventDefault();
      remove(handle.index);
      return;
    }

    const delta = KEY_MOVES[event.key];
    if (!delta) return;

    event.preventDefault();
    const step = KEY_STEP_M * (event.shiftKey ? BIG_STEP : 1);
    apply(handle.id, handle.index, proposeElementHandle(config, handle, { x: handle.x + delta[0] * step, y: handle.y + delta[1] * step }));
    onSelect(handle.index);
    refocus(handle.id);
  }

  /** Valor y texto hablado de una manija de un eje. */
  function axisValue(handle: ElementHandle): { value: number; text: string } {
    const element = config.track[handle.index];
    if (handle.kind === "end") return { value: handle.x, text: `E en x = ${formatStepped(handle.x, END)}` };
    if (handle.kind === "zoneEnd" && (element?.type === "booster" || element?.type === "trim")) {
      return { value: element.length, text: `Largo: ${formatStepped(element.length, LENGTH)}` };
    }
    if (element?.type === "hill") return { value: element.crestRadius, text: `Radio de la cresta: ${formatValue("hillCrestRadius", element.crestRadius)}` };
    const loop = element?.type === "point" ? element.loop : undefined;
    if (handle.kind === "loopTop") return { value: loop?.height ?? 0, text: `Altura del loop: ${formatValue("loopHeight", loop?.height ?? 0)}` };
    return { value: loop?.topRadius ?? 0, text: `Radio en la cima: ${formatValue("loopTopRadius", loop?.topRadius ?? 0)}` };
  }

  /** Teclado de las manijas de un eje: como un slider. */
  function axisKey(event: KeyboardEvent, handle: ElementHandle) {
    const direction = AXIS_DIRECTION[event.key];
    const element = config.track[handle.index];
    if (!direction || !element || handle.kind === "point" || handle.kind === "hillCrest" || handle.kind === "zoneStart") return;

    event.preventDefault();
    const step = AXIS_STEP[handle.kind] * (event.shiftKey ? BIG_STEP : 1) * direction;
    let next: TrackEdit;

    if (handle.kind === "end" && element.type === "end") next = moveElement(config, handle.index, element.x + step);
    else if (handle.kind === "zoneEnd" && (element.type === "booster" || element.type === "trim")) next = setZone(config, handle.index, { length: element.length + step });
    else if (handle.kind === "hillRadius" && element.type === "hill") next = setHill(config, handle.index, { crestRadius: element.crestRadius + step });
    else if (element.type === "point" && element.loop) {
      next =
        handle.kind === "loopTop"
          ? setPointLoop(config, handle.index, Math.max(KEY_MIN_LOOP_HEIGHT_M, element.loop.height + step), element.loop.topRadius)
          : setPointLoop(config, handle.index, element.loop.height, element.loop.topRadius + step);
    } else return;

    apply(handle.id, handle.index, next);
    onSelect(handle.index);
  }

  function remove(index: number) {
    const result = removeElement(config, index);
    if (!result) return;

    // Si sin él el trazado no se construye, queda elegido y su barra explica por qué.
    if ("error" in result) {
      edit = { track: config.track, limited: true, reason: result.error, id: `toolbar-${index}`, index };
      onSelect(index);
      return;
    }

    onTrack(result.track, true);
    onSelect(null);
  }
</script>

<div class="elements" bind:this={layer}>
  {#if selectedElement && selected !== null}
    <svg class="guides" aria-hidden="true">
      {#if selectedLoop}
        {@const top = loopTops.find(handle => handle.index === selected)}
        {#if top}
          <circle cx={camera.toX(top.x)} cy={camera.toY(top.y - selectedLoop.topRadius)} r={selectedLoop.topRadius * camera.scale} />
        {/if}
      {/if}
      {#if selectedElement.type === "hill"}
        {@const radius = secondary.find(handle => handle.kind === "hillRadius")}
        {#if radius?.anchor}
          {@const y = camera.toY(0) + 10}
          <line x1={camera.toX(radius.anchor.x)} y1={y} x2={camera.toX(radius.x)} y2={y} />
          <line x1={camera.toX(radius.anchor.x)} y1={y - 5} x2={camera.toX(radius.anchor.x)} y2={y + 5} />
          <line x1={camera.toX(radius.x)} y1={y - 5} x2={camera.toX(radius.x)} y2={y + 5} />
        {/if}
      {/if}
    </svg>
  {/if}

  {#each free as handle (handle.id)}
    <button
      type="button"
      class="point"
      class:crest={handle.kind === "hillCrest"}
      class:zone={handle.kind === "zoneStart"}
      class:selected={handle.index === selected}
      class:active={active === handle.id}
      data-handle={handle.id}
      style:translate={place(handle.x, handle.y)}
      aria-label={handle.name}
      aria-pressed={handle.index === selected}
      title={titleOf(handle)}
      aria-describedby={readoutHandle?.id === handle.id ? readoutId : undefined}
      onpointerdown={event => start(event, handle)}
      onpointermove={event => move(event, handle.id)}
      onpointerup={() => end(handle.id)}
      onpointercancel={() => end(handle.id)}
      onlostpointercapture={() => end(handle.id)}
      onpointerenter={event => point(event, handle.id)}
      onpointerleave={() => unpoint(handle.id)}
      onfocus={event => focusPoint(event, handle.id)}
      onblur={() => unpoint(handle.id)}
      onkeydown={event => freeKey(event, handle)}
    >
      {#if handle.letter}<span aria-hidden="true">{handle.letter}</span>{/if}
    </button>
  {/each}

  {#each [...loopTops, ...secondary, ...ends] as handle (handle.id)}
    {@const value = axisValue(handle)}
    <button
      type="button"
      class="axis-handle {handle.kind}"
      class:editing={handle.index === selected}
      class:active={active === handle.id}
      data-handle={handle.id}
      style:translate={placeHandle(handle)}
      role="slider"
      aria-label={handle.name}
      aria-valuenow={value.value}
      aria-valuetext={value.text}
      aria-orientation={handle.kind === "loopTop" ? "vertical" : "horizontal"}
      title={titleOf(handle)}
      aria-describedby={readoutHandle?.id === handle.id ? readoutId : undefined}
      onpointerdown={event => start(event, handle)}
      onpointermove={event => move(event, handle.id)}
      onpointerup={() => end(handle.id)}
      onpointercancel={() => end(handle.id)}
      onlostpointercapture={() => end(handle.id)}
      onpointerenter={event => point(event, handle.id)}
      onpointerleave={() => unpoint(handle.id)}
      onfocus={event => focusPoint(event, handle.id)}
      onblur={() => unpoint(handle.id)}
      onkeydown={event => axisKey(event, handle)}
    >
      {#if handle.letter}<span aria-hidden="true">{handle.letter}</span>{/if}
    </button>
  {/each}

  {#if toolbarShown && toolbarAt && selected !== null}
    <!-- En el escritorio, el menú flotante al costado; en el teléfono, las mismas acciones van en la hoja. -->
    <div class="toolbar" data-tour="element-menu" style:translate={`${toolbarAt.x}px ${toolbarAt.y}px`} bind:offsetWidth={toolbarWidth} bind:offsetHeight={toolbarHeight}>
      <ElementActions {config} index={selected} {onTrack} {onSelect} />
      {#if reason}<em role="status">{reason}</em>{/if}
    </div>
  {/if}

  {#if labelled}
    {@const element = config.track[labelled.index]}
    <div class="label" style:translate={place(labelled.x, labelled.y)}>
      <strong>
        {#if labelled.kind === "point"}
          x {formatStepped(labelled.x, POSITION)} · altura {formatStepped(labelled.y, HEIGHT)}
        {:else if labelled.kind === "hillCrest" && element?.type === "hill"}
          x {formatStepped(element.x, POSITION)} · <Sym symbol="h_c" /> = {formatValue("hillHeight", element.height)}
        {:else if labelled.kind === "hillRadius" && element?.type === "hill"}
          <Sym symbol="ρ_c" /> = {formatValue("hillCrestRadius", element.crestRadius)}
        {:else if labelled.kind === "end"}
          E en x = {formatStepped(labelled.x, END)}
        {:else if labelled.kind === "zoneStart"}
          x {formatStepped(labelled.x, POSITION)} · altura {formatStepped(labelled.y, HEIGHT)}
        {:else if labelled.kind === "zoneEnd" && (element?.type === "booster" || element?.type === "trim")}
          Largo {formatStepped(element.length, LENGTH)}
        {:else if element?.type === "point" && element.loop}
          <Sym symbol="h_L" /> = {formatValue("loopHeight", element.loop.height)} · R = {formatValue("loopTopRadius", element.loop.topRadius)}
        {/if}
      </strong>
      {#if edit?.id === labelled.id && edit.reason}<em>{edit.reason}</em>{/if}
    </div>
  {/if}

  {#if readoutHandle && readout}
    <ReadoutCard
      id={readoutId}
      at={screenOf(readoutHandle)}
      canvas={{ width: camera.width, height: Math.max(0, camera.height - bottomCover) }}
      avoid={readoutAvoid}
      clearance={READOUT_CLEARANCE_PX}
      title={readout.title}
      lines={readout.lines}
    />
  {/if}
</div>

<style>
  .elements {
    position: absolute;
    inset: 0;
    overflow: hidden;
    pointer-events: none;
  }

  .guides {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    overflow: visible;
  }

  .guides circle,
  .guides line {
    fill: none;
    stroke: var(--handle);
    stroke-width: 1.4;
    stroke-dasharray: 5 4;
  }

  .point,
  .axis-handle,
  .toolbar,
  .label {
    position: absolute;
    top: 0;
    left: 0;
  }

  .point {
    display: grid;
    place-items: center;
    width: 20px;
    height: 20px;
    margin: -10px 0 0 -10px;
    padding: 0;
    border: 3px solid var(--primary);
    border-radius: 50%;
    background: var(--surface);
    color: var(--primary-strong);
    font: inherit;
    font-size: 10px;
    font-weight: var(--weight-black);
    cursor: move;
    pointer-events: auto;
    touch-action: none;
    box-shadow: 0 2px 6px rgb(40 20 70 / 25%);
    transition: scale 0.12s, background 0.12s;
  }

  .point.crest {
    border-color: var(--handle);
  }

  /* Inicio de un lanzador o de unos frenos de ajuste: cuadrado, como el tramo recto que empieza ahí. */
  .point.zone {
    border-radius: 4px;
  }

  .point::before,
  .axis-handle::before {
    content: "";
    position: absolute;
    inset: -10px;
    border-radius: 50%;
  }

  .point:hover,
  .point:focus-visible {
    scale: 1.15;
    outline: none;
    box-shadow: var(--focus-ring), 0 2px 6px rgb(40 20 70 / 25%);
  }

  .point.selected {
    background: var(--primary-soft);
  }

  .point.active {
    scale: 1.2;
  }

  .axis-handle {
    display: grid;
    place-items: center;
    width: 14px;
    height: 14px;
    margin: -7px 0 0 -7px;
    padding: 0;
    border: 2.5px solid var(--handle);
    border-radius: 3px;
    background: var(--surface);
    color: var(--text);
    font: inherit;
    font-size: 9px;
    font-weight: var(--weight-black);
    rotate: 45deg;
    pointer-events: auto;
    touch-action: none;
    box-shadow: 0 2px 6px rgb(40 20 70 / 25%);
  }

  /* La letra no recibe el puntero: el toque y el hit-test caen siempre en la manija. */
  .point span,
  .axis-handle span {
    pointer-events: none;
  }

  .axis-handle span {
    rotate: -45deg;
  }

  .axis-handle.loopTop {
    cursor: ns-resize;
  }

  .axis-handle.loopRadius,
  .axis-handle.hillRadius,
  .axis-handle.zoneEnd {
    cursor: ew-resize;
  }

  /* E: círculo con su letra, como las manijas principales; se mueve solo en horizontal. */
  .axis-handle.end {
    width: 20px;
    height: 20px;
    margin: -10px 0 0 -10px;
    border: 3px solid var(--primary);
    border-radius: 50%;
    color: var(--primary-strong);
    font-size: 10px;
    rotate: 0deg;
    cursor: ew-resize;
  }

  .axis-handle.end span {
    rotate: 0deg;
  }

  .axis-handle.active,
  .axis-handle:focus-visible {
    background: var(--handle);
    outline: none;
  }

  /* E elegido: como un punto elegido. */
  .axis-handle.end.editing {
    background: var(--primary-soft);
  }

  .axis-handle.end.active,
  .axis-handle.end:focus-visible {
    background: var(--primary-soft);
    box-shadow: var(--focus-ring);
  }

  /* El elemento elegido y su loop quedan sobre los pines: son lo que se está editando. */
  .point.selected,
  .axis-handle.editing {
    z-index: 3;
  }

  /* Por encima de los pines y de la sonda: es la herramienta que se está usando. */
  /* Menú vertical: una columna de acciones con ícono y texto, al costado del elemento. */
  .toolbar {
    z-index: 4;
    display: flex;
    flex-direction: column;
    width: 210px;
    max-width: calc(100% - 16px);
    gap: 2px;
    padding: 4px;
    border: 1px solid var(--border);
    border-radius: var(--radius-md);
    background: var(--surface);
    box-shadow: var(--shadow);
    pointer-events: auto;
  }

  .toolbar em {
    padding: 4px 6px 2px;
    font-size: var(--text-12);
    font-style: normal;
    font-weight: var(--weight-bold);
    line-height: 1.4;
    color: var(--warn-text);
    white-space: normal;
  }

  /* En el teléfono no hay lugar para un menú sobre la pista: sus acciones van en la hoja del panel. */
  @media (max-width: 700px) {
    .toolbar {
      display: none;
    }
  }

  .label {
    z-index: 4;
    display: grid;
    gap: 1px;
    width: max-content;
    max-width: 260px;
    padding: 6px 10px;
    border-radius: var(--radius-md);
    background: var(--tooltip-bg);
    color: var(--tooltip-text);
    font-size: var(--text-12);
    transform: translate(-50%, calc(-100% - 20px));
    pointer-events: none;
  }

  .label em {
    font-style: normal;
    font-weight: var(--weight-bold);
    color: var(--tooltip-accent);
  }

  @media (prefers-reduced-motion: reduce) {
    .point {
      transition: none;
    }
  }
</style>
