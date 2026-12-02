<script lang="ts">
  import { ChevronDown } from "lucide-svelte";
  import { nextIndex } from "../../lib/ui/roving";
  import { placeBelow, fitLeft, LIST_MAX_HEIGHT_PX } from "../../lib/ui/popover-place";
  import type { IconComponent } from "../../lib/ui/icon";

  /**
   * Botón con un menú de acciones (role="menu"): cada opción hace algo, no
   * elige un valor. Teclado: flechas, Home y End recorren; Enter o Espacio
   * ejecutan; Esc cierra y devuelve el foco al botón. Abierto con el mouse,
   * ninguna fila queda marcada hasta pasar por ella o usar una flecha.
   */
  interface Item {
    id: string;
    label: string;
    icon?: IconComponent;
    onSelect: () => void;
  }

  interface Props {
    label: string;
    icon?: IconComponent;
    items: Item[];
    variant?: "primary" | "secondary";
  }

  let { label, icon: Icon, items, variant = "secondary" }: Props = $props();

  const uid = $props.id();
  let trigger: HTMLButtonElement;
  let menu: HTMLDivElement;
  let entries: HTMLDivElement[] = $state([]);
  let open = $state(false);
  /**
   * El segundo clic sobre el botón cierra: al presionar, la lista (popover
   * con cierre al tocar afuera) ya se cierra sola, y el clic no debe abrirla otra vez.
   */
  let closeOnClick = false;

  function toggleFromClick() {
    if (closeOnClick) {
      closeOnClick = false;
      return;
    }
    show();
  }
  /** Fila activa; -1 = ninguna (recién abierto con el mouse). */
  let active = $state(-1);
  let place = $state(placeBelow({ top: 0, bottom: 0, left: 0, width: 0 }, 0));

  /** Con el teclado se abre en una fila; con el mouse, en ninguna. */
  function show(index = -1) {
    const rect = trigger.getBoundingClientRect();
    place = placeBelow(rect, window.innerHeight);
    active = index;
    menu.showPopover();
    // Ya medida: si a la derecha no entra, se alinea al borde derecho del disparador.
    place = { ...place, left: fitLeft(rect, Math.max(menu.offsetWidth, rect.width), window.innerWidth) };
    // Foco ya: una tecla pulsada justo después de abrir no debe caer en el botón.
    (entries[index] ?? menu).focus();
  }

  function run(index: number) {
    menu.hidePopover();
    trigger.focus();
    items[index].onSelect();
  }

  function triggerKey(event: KeyboardEvent) {
    if (!["ArrowDown", "ArrowUp", "Enter", " "].includes(event.key)) return;
    event.preventDefault();
    show(event.key === "ArrowUp" ? items.length - 1 : 0);
  }

  function menuKey(event: KeyboardEvent) {
    const next = nextIndex(active, event.key, items.length);

    if (next !== null) {
      event.preventDefault();
      active = next;
      entries[next]?.focus();
    } else if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      if (active >= 0) run(active);
    } else if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      menu.hidePopover();
      trigger.focus();
    } else if (event.key === "Tab") {
      menu.hidePopover();
    }
  }

  function toggled(event: ToggleEvent) {
    open = event.newState === "open";
  }
</script>

<button
  bind:this={trigger}
  type="button"
  class="trigger {variant}"
  aria-haspopup="menu"
  aria-expanded={open}
  aria-controls={`${uid}-menu`}
  onpointerdown={() => (closeOnClick = open)}
  onclick={toggleFromClick}
  onkeydown={triggerKey}
>
  {#if Icon}<Icon size={15} />{/if}
  <span>{label}</span>
  <ChevronDown size={15} />
</button>

<div
  bind:this={menu}
  popover="auto"
  id={`${uid}-menu`}
  class="list-panel"
  class:flip={place.flip}
  role="menu"
  aria-label={label}
  tabindex="-1"
  style:top={`${place.top}px`}
  style:left={`${place.left}px`}
  style:min-width={`${place.minWidth}px`}
  style:max-height={`${LIST_MAX_HEIGHT_PX}px`}
  onkeydown={menuKey}
  ontoggle={toggled}
>
  {#each items as item, index (item.id)}
    {@const ItemIcon = item.icon}
    <!-- El teclado lo maneja el menú (foco itinerante); el clic ejecuta. -->
    <!-- svelte-ignore a11y_click_events_have_key_events -->
    <div
      bind:this={entries[index]}
      class="list-row"
      class:is-active={index === active}
      role="menuitem"
      tabindex={index === active ? 0 : -1}
      onclick={() => run(index)}
      onpointermove={() => (active = index)}
      onpointerleave={() => (active = -1)}
    >
      {#if ItemIcon}<span class="list-icon"><ItemIcon size={15} /></span>{/if}
      {item.label}
    </div>
  {/each}
</div>

<style>
  .trigger {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: var(--space-2);
    height: var(--control-md);
    padding: 0 var(--space-3);
    border: 1px solid var(--border-strong);
    border-radius: var(--radius-md);
    background: var(--surface);
    color: var(--text);
    font: inherit;
    font-size: var(--text-13);
    font-weight: var(--weight-bold);
    white-space: nowrap;
    cursor: pointer;
  }

  .trigger.primary {
    border-color: var(--primary);
    background: var(--primary);
    color: var(--on-primary);
  }

  .trigger:hover {
    border-color: var(--primary);
  }

  .trigger:focus-visible {
    outline: none;
    box-shadow: var(--focus-ring);
  }
</style>
