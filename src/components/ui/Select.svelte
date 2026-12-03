<script lang="ts" generics="T extends string">
  import { ChevronDown } from "lucide-svelte";
  import Popover from "./Popover.svelte";
  import { nextIndex } from "../../lib/ui/roving";
  import { LIST_MAX_HEIGHT_PX } from "../../lib/ui/popover-place";

  /**
   * Lista desplegable propia (la lista nativa del sistema no sigue el diseño),
   * sobre `Popover`, como los menús: se coloca y se voltea igual. Teclado: flechas, Home y End recorren; Enter o Espacio eligen; Esc cierra
   * sin cambiar nada; un clic afuera también cierra. La opción elegida se
   * tiñe; abierta con el mouse, ninguna queda marcada como activa.
   */
  interface Option {
    value: T;
    label: string;
    description?: string;
  }

  interface Props {
    label: string;
    value: T;
    options: Option[];
    onChange: (value: T) => void;
    /** Compacto (`sm`): el alto de un `Button` chico, para encabezados. */
    size?: "md" | "sm";
    /** Letra tenue antes del valor («Y», «X»); el nombre accesible sigue siendo `label`. */
    prefix?: string;
  }

  let { label, value, options, onChange, size = "md", prefix }: Props = $props();

  const uid = $props.id();
  const listId = `${uid}-list`;

  let trigger: HTMLButtonElement | undefined = $state();
  let popover: Popover;
  let open = $state(false);
  /** El valor no entra en el botón: el tooltip lo muestra entero (si entra, repetiría lo visible). */
  let cut = $state(false);
  let valueText: HTMLSpanElement | undefined = $state();

  function measure() {
    cut = !!valueText && valueText.scrollWidth > valueText.clientWidth;
  }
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
  /** Opción activa para el teclado; -1 = ninguna (recién abierta con el mouse). */
  let active = $state(-1);
  let current = $derived(options.find(option => option.value === value));

  /** Con el teclado se abre sobre la elegida; con el mouse, sin ninguna activa. */
  function show(fromKeyboard = false) {
    active = fromKeyboard ? Math.max(0, options.findIndex(option => option.value === value)) : -1;
    popover.show();
    // Foco ya: una tecla pulsada justo después de abrir no debe caer en el disparador.
    popover.panel().focus();
  }

  function close() {
    popover.hide();
    trigger?.focus();
  }

  function choose(index: number) {
    if (options[index].value !== value) onChange(options[index].value);
    close();
  }

  function triggerKey(event: KeyboardEvent) {
    if (!["ArrowDown", "ArrowUp", "Enter", " "].includes(event.key)) return;
    event.preventDefault();
    show(true);
  }

  function listKey(event: KeyboardEvent) {
    // Sin ninguna activa (abierta con el mouse), las flechas parten de la elegida, como en un select nativo.
    const from = active >= 0 ? active : options.findIndex(option => option.value === value);
    const next = nextIndex(from, event.key, options.length);

    if (next !== null) {
      event.preventDefault();
      active = next;
    } else if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      if (active >= 0) {
        choose(active);
      } else {
        close();
      }
    } else if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      close();
    } else if (event.key === "Tab") {
      popover.hide();
    }
  }
</script>

<button
  bind:this={trigger}
  type="button"
  class="trigger {size}"
  title={cut ? `${label}: ${current?.label ?? ""}` : undefined}
  aria-haspopup="listbox"
  aria-expanded={open}
  aria-controls={listId}
  aria-label={`${label}: ${current?.label ?? ""}`}
  onpointerenter={measure}
  onpointerdown={() => (closeOnClick = open)}
  onclick={toggleFromClick}
  onkeydown={triggerKey}
>
  {#if prefix}<span class="prefix" aria-hidden="true">{prefix}</span>{/if}
  <span class="value" bind:this={valueText}>{current?.label ?? ""}</span>
  <ChevronDown size={size === "sm" ? 14 : 15} />
</button>

<Popover
  bind:this={popover}
  id={listId}
  {label}
  role="listbox"
  class="list-panel"
  side="below"
  align="start"
  anchor={trigger}
  matchWidth
  maxHeight={LIST_MAX_HEIGHT_PX}
  activeDescendant={open && active >= 0 ? `${uid}-option-${active}` : undefined}
  onToggle={value => (open = value)}
  onkeydown={listKey}
>
  {#each options as option, index (option.value)}
    <!-- El teclado lo maneja el listbox (aria-activedescendant); el clic elige. -->
    <!-- svelte-ignore a11y_click_events_have_key_events -->
    <div
      id={`${uid}-option-${index}`}
      class="list-row"
      class:is-active={index === active}
      role="option"
      tabindex="-1"
      aria-selected={option.value === value}
      onclick={() => choose(index)}
      onpointermove={() => (active = index)}
      onpointerleave={() => (active = -1)}
    >
      {option.label}
      {#if option.description}<span class="list-detail">{option.description}</span>{/if}
    </div>
  {/each}
</Popover>

<style>
  .trigger {
    display: inline-flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-2);
    min-width: 0;
    max-width: 100%;
    height: var(--control-md);
    padding: 0 var(--space-2) 0 var(--space-3);
    border: 1px solid var(--border-strong);
    border-radius: var(--radius-md);
    background: var(--surface);
    color: var(--text);
    font: inherit;
    font-size: var(--text-13);
    font-weight: var(--weight-bold);
    cursor: pointer;
  }

  .trigger.sm {
    gap: var(--space-1);
    height: var(--control-sm);
    padding: 0 var(--space-1) 0 var(--space-2);
    font-size: var(--text-12);
  }

  .trigger :global(svg) {
    flex: none;
  }

  .prefix {
    flex: none;
    color: var(--muted);
    font-weight: var(--weight-black);
  }

  .value {
    flex: 1;
    min-width: 0;
    text-align: left;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .trigger:hover {
    border-color: var(--primary);
  }

  .trigger:focus-visible {
    outline: none;
    box-shadow: var(--focus-ring);
  }
</style>
