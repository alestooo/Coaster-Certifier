<script lang="ts">
  import { onDestroy } from "svelte";
  import { Download } from "lucide-svelte";
  import type { AuditResult } from "../../lib/live-audit.svelte";
  import type { ReportExporter } from "../../lib/report/exporter";
  import type { ReportImages } from "../../lib/report/types";
  import { designName } from "../../lib/report-text";
  import Dialog from "../ui/Dialog.svelte";
  import ActionMenu from "../ui/ActionMenu.svelte";
  import ReportView from "./ReportView.svelte";
  import DownloadStatus from "./DownloadStatus.svelte";
  import { reportDownloadMenu } from "./download-menu";
  import type { DownloadNotice } from "./download-notice";

  /**
   * El informe de certificación en pantalla, con sus descargas: solo las del
   * documento (PDF, página web, imprimir); las demás están en el dictamen. Se
   * emite al abrirlo (fecha y hora de la ficha), y lo que se descarga desde
   * acá lleva esa misma emisión. Cerrado no se dibuja: no hay trabajo por cada
   * cambio del diseño. Ctrl+P imprime el documento del informe, no la ventana.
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
  let isOpen = $state(false);
  let issuedAt = $state<Date | null>(null);
  let images = $state<ReportImages>({});
  let imagesFailed = $state(false);

  let doc = $derived(isOpen && issuedAt ? exporter.document(result, issuedAt) : null);
  let downloads = $derived(reportDownloadMenu(exporter.items, () => issuedAt ?? undefined));
  const run = (id: string) => void exporter.items.find(entry => entry.id === id)?.run(issuedAt ?? undefined);

  export function open() {
    issuedAt = new Date();
    isOpen = true;
    dialog.showModal();
    onOpenChange(true);
  }

  function closed() {
    isOpen = false;
    images = {};
    onOpenChange(false);
  }

  // Si se desmonta abierto (el resultado dejó de existir), los avisos vuelven al taller.
  onDestroy(() => {
    if (isOpen) onOpenChange(false);
  });

  // Las figuras del resultado que se muestra, solo con el informe abierto (se dibujan una vez por resultado).
  $effect(() => {
    if (!isOpen) return;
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
      run("print");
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
    onClose={closed}
  >
    {#snippet actions()}
      <ActionMenu label="Descargar" icon={Download} items={downloads} variant="primary" align="end" />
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

  /* Como los avisos del taller: al costado (abajo a la derecha, lejos de «Descargar») y compacto. */
  .notice {
    position: fixed;
    right: 16px;
    bottom: 16px;
    z-index: 1;
    width: min(340px, calc(100vw - 32px));
  }

  @media (max-width: 700px) {
    .paper {
      padding: 0;
    }
  }

  /*
   * Imprimir desde el menú del navegador con el informe abierto: solo la hoja,
   * entera. «Imprimir…» y Ctrl+P imprimen el documento del informe (mejor
   * paginado); esto cubre el menú del navegador.
   */
  @media print {
    /* Sin especificidad (:where), así la hoja vuelve a verse con una regla simple. */
    :global(:where(body:has(dialog.report-dialog[open])) *) {
      visibility: hidden;
    }

    :global(dialog.report-dialog[open]) {
      position: absolute;
      inset: 0 auto auto 0;
      width: 100%;
      max-width: none;
      height: auto;
      max-height: none;
      overflow: visible;
      border: 0;
      box-shadow: none;
    }

    :global(dialog.report-dialog[open] .body) {
      overflow: visible;
    }

    :global(dialog.report-dialog[open]::backdrop) {
      background: none;
      backdrop-filter: none;
    }

    .paper {
      padding: 0;
      background: none;
    }

    .paper :global(article),
    .paper :global(article *) {
      visibility: visible;
    }

    .paper :global(article) {
      max-width: none;
      box-shadow: none;
    }

    .notice {
      display: none;
    }
  }
</style>
