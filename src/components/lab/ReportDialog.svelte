<script lang="ts">
  import { Download, FileDown } from "lucide-svelte";
  import type { AuditResult } from "../../lib/live-audit.svelte";
  import type { ReportExporter } from "../../lib/report/exporter";
  import type { ReportImages } from "../../lib/report/types";
  import { designName } from "../../lib/report-text";
  import Dialog from "../ui/Dialog.svelte";
  import Button from "../ui/Button.svelte";
  import ActionMenu from "../ui/ActionMenu.svelte";
  import ReportView from "./ReportView.svelte";
  import DownloadStatus from "./DownloadStatus.svelte";
  import { downloadMenu } from "./download-menu";
  import type { DownloadNotice } from "./download-notice";

  /**
   * El informe de certificación en pantalla, con sus descargas. Se emite al
   * abrirlo (fecha y hora de la ficha). Ctrl+P imprime el documento del
   * informe, no la ventana del taller.
   */
  let {
    result,
    exporter,
    notice = null,
    onDismissNotice = () => {},
    onOpenChange = () => {}
  }: {
    result: AuditResult;
    exporter: ReportExporter;
    /** Aviso de la descarga en curso o fallida: el diálogo modal tapa los avisos del taller. */
    notice?: DownloadNotice | null;
    onDismissNotice?: () => void;
    onOpenChange?: (open: boolean) => void;
  } = $props();

  let dialog: ReturnType<typeof Dialog>;
  let issuedAt = $state<Date | null>(null);
  let images = $state<ReportImages>({});
  let imagesFailed = $state(false);

  let doc = $derived(issuedAt ? exporter.document(result, issuedAt) : null);
  let downloads = $derived(downloadMenu(exporter.items));
  const item = (id: string) => exporter.items.find(entry => entry.id === id);

  export function open() {
    issuedAt = new Date();
    dialog.showModal();
    onOpenChange(true);
  }

  // Las figuras del resultado que se muestra (se dibujan una vez por resultado).
  $effect(() => {
    if (!issuedAt) return;
    const shown = result;
    images = {};
    imagesFailed = false;
    exporter.reportImages(shown).then(
      drawn => {
        if (shown === result) images = drawn;
      },
      () => {
        if (shown === result) imagesFailed = true;
      }
    );
  });

  function onKeydown(event: KeyboardEvent) {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "p") {
      event.preventDefault();
      void item("print")?.run();
    }
  }
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="report-keys" onkeydown={onKeydown}>
  <Dialog
    bind:this={dialog}
    class="report-dialog"
    title={`Informe de certificación · ${designName(result.config)}`}
    wide
    onClose={() => onOpenChange(false)}
  >
    {#snippet actions()}
      <Button size="sm" variant="primary" onclick={() => void item("pdf")?.run()}><FileDown size={15} /> Descargar PDF</Button>
      <ActionMenu label="Descargar" icon={Download} items={downloads} />
    {/snippet}

    <div class="paper">
      {#if doc}
        <ReportView {doc} {images} {imagesFailed} />
      {/if}
    </div>

    {#if notice}
      <div class="notice">
        <DownloadStatus {notice} onDismiss={onDismissNotice} />
      </div>
    {/if}
  </Dialog>
</div>

<style>
  .report-keys {
    display: contents;
  }

  .paper {
    padding: var(--space-6) var(--space-4);
    background: var(--surface-muted);
  }

  .notice {
    position: fixed;
    bottom: 16px;
    left: 50%;
    z-index: 1;
    width: min(360px, calc(100vw - 32px));
    translate: -50% 0;
  }

  @media (max-width: 700px) {
    .paper {
      padding: 0;
    }
  }
</style>
