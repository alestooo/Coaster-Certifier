<script lang="ts">
  import Button from "./ui/Button.svelte";

  /**
   * Error en el lugar de lo que no se pudo descargar (el taller, las gráficas,
   * un panel), con la acción que lo repara. Los avisos sueltos sobre el lienzo
   * son `Toast`.
   */
  interface Props {
    message: string;
    /** Qué hacer; por defecto, reintentar cuando vuelva la conexión. */
    hint?: string;
    actionLabel?: string;
    onRetry: () => void;
  }

  let { message, hint = "Revisá la conexión y probá de nuevo.", actionLabel = "Reintentar", onRetry }: Props = $props();
</script>

<div class="load-error" role="alert">
  <p>{message} {hint}</p>
  <div class="actions">
    <Button size="sm" variant="secondary" onclick={onRetry}>{actionLabel}</Button>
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
