<script lang="ts" module>
  /** Lo que dura el aviso si no se lo toca (ms). */
  export const UNDO_NOTICE_MS = 8000;
</script>

<script lang="ts">
  import { X } from "lucide-svelte";
  import Button from "../ui/Button.svelte";
  import IconButton from "../ui/IconButton.svelte";

  /**
   * Aviso de algo recién aplicado («Corrección aplicada») con «Deshacer».
   * Se va solo a los 8 s; con el puntero o el foco adentro, espera.
   */
  interface Props {
    message: string;
    onUndo: () => void;
    onDismiss: () => void;
  }

  let { message, onUndo, onDismiss }: Props = $props();

  let element: HTMLDivElement;
  let timer: ReturnType<typeof setTimeout> | null = null;

  function stop() {
    if (timer) clearTimeout(timer);
    timer = null;
  }

  function start() {
    stop();
    timer = setTimeout(() => onDismiss(), UNDO_NOTICE_MS);
  }

  /** Vuelve a contar solo si ni el puntero ni el foco siguen adentro. */
  function resume() {
    if (element.matches(":hover") || element.contains(document.activeElement)) return;
    start();
  }

  function focusLeft(event: FocusEvent) {
    if (event.relatedTarget instanceof Node && element.contains(event.relatedTarget)) return;
    resume();
  }

  $effect(() => {
    start();
    return stop;
  });
</script>

<div bind:this={element} class="toast" role="status" onpointerenter={stop} onpointerleave={resume} onfocusin={stop} onfocusout={focusLeft}>
  <span class="message">{message}</span>
  <Button size="sm" variant="secondary" onclick={onUndo}>Deshacer</Button>
  <IconButton label="Cerrar aviso" icon={X} size="sm" onclick={onDismiss} />
</div>

<style>
  .toast {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    padding: var(--space-2) var(--space-2) var(--space-2) var(--space-3);
    border: 1px solid var(--border);
    border-radius: var(--radius-md);
    background: var(--surface);
    box-shadow: var(--shadow-lg);
    color: var(--text);
    font-size: var(--text-13);
    font-weight: var(--weight-bold);
  }

  .message {
    flex: 1;
    min-width: 0;
  }
</style>
