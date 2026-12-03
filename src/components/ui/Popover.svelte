<script lang="ts">
  import { untrack, type Snippet } from "svelte";
  import { placePopover, type PopoverAlign, type PopoverSide } from "../../lib/ui/popover-place";

  /**
   * Panel anclado a un disparador con la API `popover` del navegador: se
   * cierra al tocar afuera, con Esc y cuando el foco se va a otra parte (con
   * Tab: abierto, el taller no atiende sus atajos), se coloca del lado que
   * entra (con volteo) y, si el foco estaba adentro al cerrarse, vuelve al
   * disparador.
   * Lo usan las listas (`Select`), los menús (`ActionMenu`) y los paneles del
   * lienzo (Vista).
   *
   * El disparador puede abrirlo con `popovertarget={id}` (el navegador lo
   * alterna y su clic no cuenta como «afuera») o con `show()`.
   */
  interface Props {
    id: string;
    label: string;
    role?: "dialog" | "menu" | "listbox";
    side?: PopoverSide;
    align?: PopoverAlign;
    anchor: HTMLElement | undefined;
    /** Al menos tan ancho como el disparador (listas). */
    matchWidth?: boolean;
    /** Alto máximo aunque haya más lugar (px). */
    maxHeight?: number;
    class?: string;
    /** Opción activa de una lista cuyo foco queda en el panel (`aria-activedescendant`). */
    activeDescendant?: string;
    onToggle?: (open: boolean) => void;
    onkeydown?: (event: KeyboardEvent) => void;
    /**
     * Abierto y fijo (el recorrido guiado lo muestra): no se cierra al tocar
     * afuera ni cuando el foco se va. Al soltarlo, se cierra.
     */
    pinned?: boolean;
    /** Destino del recorrido guiado (`data-tour` del panel). */
    tour?: string;
    children: Snippet;
  }

  let {
    id,
    label,
    role = "dialog",
    side = "below",
    align = "start",
    anchor,
    matchWidth = false,
    maxHeight = Infinity,
    class: className = "",
    activeDescendant,
    onToggle,
    onkeydown,
    pinned = false,
    tour,
    children
  }: Props = $props();

  let element: HTMLDivElement;
  let open = $state(false);
  /** Recién abierto y todavía sin colocar: invisible (pero enfocable) hasta el primer cálculo. */
  let ready = $state(false);
  let place = $state({ top: 0, left: 0, maxHeight: 0, minWidth: 0 });
  /** El foco estaba adentro al empezar a cerrarse: vuelve al disparador. */
  let focusInside = false;

  export function show() {
    if (!element.matches(":popover-open")) element.showPopover();
    position();
  }

  export function hide() {
    if (element.matches(":popover-open")) element.hidePopover();
  }

  export function isOpen(): boolean {
    return open;
  }

  export function panel(): HTMLElement {
    return element;
  }

  function position() {
    if (!anchor) return;

    const rect = anchor.getBoundingClientRect();
    const minWidth = matchWidth ? rect.width : 0;
    const border = element.offsetHeight - element.clientHeight;
    const natural = element.scrollHeight + border;
    const size = { width: Math.max(element.offsetWidth, minWidth), height: Math.min(natural, maxHeight) };
    const placement = placePopover(rect, size, { width: window.innerWidth, height: window.innerHeight }, { side, align });

    place = { top: placement.top, left: placement.left, maxHeight: Math.min(placement.maxHeight, maxHeight), minWidth };
    ready = true;
  }

  function beforeToggle(event: ToggleEvent) {
    if (event.newState === "open") {
      ready = false;
    } else {
      focusInside = element.contains(document.activeElement);
    }
  }

  // Fijo: se abre (cambiar `popover` de auto a manual cierra uno abierto, así que va después del cambio).
  $effect(() => {
    if (pinned) untrack(show);
  });

  /** El foco se fue a otra parte de la página (no al disparador): se cierra. Si la ventana pierde el foco, no. Fijo, no. */
  function focusLeft(event: FocusEvent) {
    if (pinned) return;
    const next = event.relatedTarget;
    if (!(next instanceof Node) || element.contains(next) || anchor?.contains(next)) return;
    hide();
  }

  function toggled(event: ToggleEvent) {
    open = event.newState === "open";

    if (open) {
      if (!ready) position();
    } else if (focusInside) {
      focusInside = false;
      // `toggle` llega después: si lo elegido ya tomó el foco (un diálogo, el recorrido), se respeta.
      const active = document.activeElement;
      if (!active || active === document.body || element.contains(active)) anchor?.focus();
    }

    onToggle?.(open);
  }
</script>

<svelte:window onresize={() => open && position()} />

<div
  bind:this={element}
  {id}
  popover={pinned ? "manual" : "auto"}
  class="popover-panel {className}"
  data-tour={tour}
  class:ready
  {role}
  aria-label={label}
  aria-activedescendant={activeDescendant}
  tabindex="-1"
  style:top={`${place.top}px`}
  style:left={`${place.left}px`}
  style:max-height={`${place.maxHeight}px`}
  style:min-width={place.minWidth ? `${place.minWidth}px` : undefined}
  onbeforetoggle={beforeToggle}
  ontoggle={toggled}
  onfocusout={focusLeft}
  {onkeydown}
>
  {@render children()}
</div>

<style>
  .popover-panel:not(.ready) {
    opacity: 0;
  }
</style>
