<script lang="ts">
  import { ChevronDown } from "lucide-svelte";
  import Popover from "./Popover.svelte";
  import { nextIndex } from "../../lib/ui/roving";
  import { LIST_MAX_HEIGHT_PX, type PopoverAlign, type PopoverSide } from "../../lib/ui/popover-place";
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
    /** «round»: un círculo con solo el ícono (el texto queda como nombre accesible). */
    appearance?: "button" | "round";
    side?: PopoverSide;
    align?: PopoverAlign;
    /** Destino del recorrido guiado (`data-tour` del botón). */
    tour?: string;
  }

  let { label, icon: Icon, items, variant = "secondary", appearance = "button", side = "below", align = "start", tour }: Props = $props();

  const uid = $props.id();
  const menuId = `${uid}-menu`;
  let trigger: HTMLButtonElement | undefined = $state();
  let popover: Popover;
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

  /** Con el teclado se abre en una fila; con el mouse, en ninguna. */
  function show(index = -1) {
    active = index;
    popover.show();
    // Foco ya: una tecla pulsada justo después de abrir no debe caer en el botón.
    (entries[index] ?? popover.panel()).focus();
  }

  function run(index: number) {
    popover.hide();
    trigger?.focus();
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
      popover.hide();
      trigger?.focus();
    } else if (event.key === "Tab") {
      popover.hide();
    }
  }
</script>

<button
  bind:this={trigger}
  type="button"
  class="trigger {variant} {appearance}"
  data-tour={tour}
  class:toggle-button={appearance === "round"}
  aria-haspopup="menu"
  aria-expanded={open}
  aria-controls={menuId}
  aria-label={appearance === "round" ? label : undefined}
  title={appearance === "round" ? label : undefined}
  onpointerdown={() => (closeOnClick = open)}
  onclick={toggleFromClick}
  onkeydown={triggerKey}
>
  {#if Icon}<Icon size={appearance === "round" ? 18 : 15} />{/if}
  {#if appearance === "button"}
    <span>{label}</span>
    <ChevronDown size={15} />
  {/if}
</button>

<Popover
  bind:this={popover}
  id={menuId}
  {label}
  role="menu"
  {side}
  {align}
  anchor={trigger}
  matchWidth={appearance === "button"}
  maxHeight={LIST_MAX_HEIGHT_PX}
  onToggle={value => (open = value)}
  onkeydown={menuKey}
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
</Popover>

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

  /* Redondo: del alto de la barra flotante del lienzo, con su misma superficie. */
  .trigger.round {
    width: var(--canvas-control);
    height: var(--canvas-control);
    padding: 0;
    border: 1px solid var(--border);
    border-radius: 50%;
    background: rgb(255 255 255 / 92%);
    color: var(--text-soft);
    box-shadow: var(--shadow-sm);
    backdrop-filter: blur(6px);
  }
</style>
