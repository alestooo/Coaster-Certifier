<script lang="ts">
  import { X } from "lucide-svelte";
  import Button from "./ui/Button.svelte";
  import IconButton from "./ui/IconButton.svelte";

  /**
   * Aviso de algo que falló: una parte de la app que no se pudo descargar
   * (con «Reintentar») o algo que no se pudo hacer (con la acción que lo
   * arregla, o sin acción).
   */
  interface Props {
    message: string;
    /** Qué hacer; por defecto, reintentar cuando vuelva la conexión. Vacío si el mensaje ya lo dice. */
    hint?: string;
    actionLabel?: string;
    /** La acción del botón; sin ella, el aviso no tiene botón. */
    onRetry?: () => void;
    /** Si se da, el aviso se puede cerrar. */
    onDismiss?: () => void;
    /** Aviso suelto sobre el lienzo (con sombra); quien lo muestra decide dónde va. */
    floating?: boolean;
  }

  let { message, hint = "Revisá la conexión y probá de nuevo.", actionLabel = "Reintentar", onRetry, onDismiss, floating = false }: Props = $props();
</script>

<div class="load-error" class:floating role="alert">
  <p>{hint ? `${message} ${hint}` : message}</p>
  <div class="actions">
    {#if onRetry}<Button size="sm" variant="secondary" onclick={onRetry}>{actionLabel}</Button>{/if}
    {#if onDismiss}
      <IconButton label="Cerrar aviso" icon={X} size="sm" onclick={onDismiss} />
    {/if}
  </div>
</div>

<style>
  .load-error {
    display: grid;
    gap: 8px;
    padding: 10px;
    border-radius: 10px;
    background: var(--danger-soft);
    color: var(--danger-text);
    font-size: 12.5px;
  }

  .floating {
    box-shadow: var(--shadow-lg);
  }

  .actions {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }

  p {
    margin: 0;
  }
</style>
