<script lang="ts">
  import Spinner from "../ui/Spinner.svelte";
  import LoadError from "../LoadError.svelte";
  import type { DownloadNotice } from "./download-notice";

  /**
   * Aviso flotante de una descarga: «Generando el PDF…» mientras se prepara,
   * o el error con «Reintentar». Lo muestra el taller, o el informe cuando
   * está abierto (un diálogo modal tapa los avisos de afuera).
   */
  let { notice, onDismiss }: { notice: DownloadNotice; onDismiss: () => void } = $props();
</script>

{#if notice.kind === "progress"}
  <div class="progress" role="status">
    <span class="lead"><Spinner size={15} /></span>
    {notice.message}
  </div>
{:else}
  <LoadError floating message={notice.message} hint="" onRetry={notice.retry} {onDismiss} />
{/if}

<style>
  .progress {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    padding: 10px 12px;
    border-radius: 10px;
    background: var(--surface);
    box-shadow: var(--shadow-lg);
    color: var(--text);
    font-size: var(--text-13);
    font-weight: var(--weight-bold);
  }

  .lead {
    display: inline-flex;
    color: var(--primary);
  }
</style>
