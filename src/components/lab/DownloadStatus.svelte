<script lang="ts">
  import Toast from "../ui/Toast.svelte";
  import { DOWNLOAD_DONE_MS, noticeParts, type DownloadNotice } from "./download-notice";

  /**
   * Aviso de una descarga: «Generando el PDF…» mientras se prepara, «Informe
   * descargado (PDF)» al terminar (se va solo) o el error con «Reintentar».
   * Lo muestra el taller, o el informe cuando está abierto (un diálogo modal
   * tapa los avisos de afuera).
   */
  let { notice, onDismiss }: { notice: DownloadNotice; onDismiss: () => void } = $props();
</script>

{#key notice}
  {#if notice.kind === "progress"}
    <Toast tone="progress" title={notice.message} />
  {:else if notice.kind === "success"}
    <Toast tone="success" title={notice.message} duration={DOWNLOAD_DONE_MS} {onDismiss} />
  {:else}
    {@const parts = noticeParts(notice.message)}
    <Toast tone="error" title={parts.title} detail={parts.detail} action={{ label: "Reintentar", run: notice.retry }} {onDismiss} />
  {/if}
{/key}
