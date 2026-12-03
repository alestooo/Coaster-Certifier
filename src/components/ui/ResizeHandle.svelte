<script lang="ts">
  import { clampSize, resizeByKey } from "../../lib/ui/resize";

  /**
   * Borde que cambia el alto de un panel de abajo: arrastrarlo hacia arriba
   * lo agranda. Con el teclado, ↑ y ↓ (Shift: pasos más grandes); Enter o un
   * doble clic lo restablecen. Se ubica sobre el borde superior del panel,
   * que tiene que estar posicionado.
   */
  interface Props {
    label: string;
    value: number;
    min: number;
    max: number;
    /** Mientras se arrastra o con cada tecla: el alto nuevo, ya dentro de los límites. */
    onChange: (value: number) => void;
    /** Al soltar o después de una tecla: el alto que queda (para recordarlo). */
    onCommit: (value: number) => void;
    onReset: () => void;
  }

  let { label, value, min, max, onChange, onCommit, onReset }: Props = $props();

  /** Botón principal del puntero. */
  const PRIMARY_BUTTON = 0;

  /** El arrastre en curso: dónde empezó el puntero, el alto de entonces y si el alto cambió. */
  let drag: { pointerId: number; startY: number; startValue: number; moved: boolean } | null = null;

  function onPointerDown(event: PointerEvent) {
    if (event.button !== PRIMARY_BUTTON) return;
    event.preventDefault();
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    drag = { pointerId: event.pointerId, startY: event.clientY, startValue: value, moved: false };
  }

  function onPointerMove(event: PointerEvent) {
    if (!drag || event.pointerId !== drag.pointerId || event.clientY === drag.startY) return;
    drag = { ...drag, moved: true };
    onChange(clampSize(drag.startValue + (drag.startY - event.clientY), { min, max }));
  }

  function onPointerEnd(event: PointerEvent) {
    if (!drag || event.pointerId !== drag.pointerId) return;
    const moved = drag.moved;
    drag = null;
    // Un clic sin arrastrar no guarda nada: el alto recordado puede ser mayor que el que entra ahora.
    if (moved) onCommit(value);
  }

  function onKeyDown(event: KeyboardEvent) {
    if (event.key === "Enter") {
      event.preventDefault();
      onReset();
      return;
    }
    const next = resizeByKey(event.key, event.shiftKey, value, { min, max });
    if (next === null) return;
    event.preventDefault();
    onChange(next);
    onCommit(next);
  }
</script>

<!-- Un separador con valor y foco es interactivo en ARIA (el patrón «window splitter»); Svelte no lo sabe. -->
<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
<div
  class="resize-handle"
  role="separator"
  aria-label={label}
  aria-orientation="horizontal"
  aria-valuenow={Math.round(value)}
  aria-valuemin={min}
  aria-valuemax={max}
  tabindex="0"
  title="Arrastrá para cambiar el alto; doble clic lo restablece"
  onpointerdown={onPointerDown}
  onpointermove={onPointerMove}
  onpointerup={onPointerEnd}
  onpointercancel={onPointerEnd}
  ondblclick={onReset}
  onkeydown={onKeyDown}
>
  <span class="grip" aria-hidden="true"></span>
</div>

<style>
  /* 16 px de agarre centrados en el borde de arriba del panel; 24 px con el dedo. */
  .resize-handle {
    position: absolute;
    top: -8px;
    left: 0;
    right: 0;
    z-index: 5;
    display: grid;
    place-items: center;
    height: 16px;
    cursor: row-resize;
    touch-action: none;
    outline: none;
  }

  .grip {
    width: 44px;
    height: 4px;
    border-radius: var(--radius-pill);
    background: var(--border-strong);
    opacity: 0;
    transition: opacity 120ms ease;
  }

  @media (pointer: coarse) {
    .resize-handle {
      top: -12px;
      height: 24px;
    }
  }

  .resize-handle:hover .grip,
  .resize-handle:focus-visible .grip {
    opacity: 1;
  }

  .resize-handle:focus-visible .grip {
    background: var(--primary);
    box-shadow: var(--focus-ring);
  }

  @media (prefers-reduced-motion: reduce) {
    .grip {
      transition: none;
    }
  }
</style>
