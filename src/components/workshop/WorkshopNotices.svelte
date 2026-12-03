<script lang="ts">
  import { tick } from "svelte";
  import Notices from "./Notices.svelte";
  import UndoToast from "./UndoToast.svelte";
  import DownloadStatus from "../lab/DownloadStatus.svelte";
  import LoadError from "../LoadError.svelte";
  import { workshopParts } from "../../lib/workshop-parts";
  import { sameRevision, type DesignSession, type Revision } from "../../lib/design-session.svelte";
  import type { DownloadNotice } from "../lab/download-notice";

  /**
   * Avisos del taller sobre el lienzo: lo recién aplicado (con «Deshacer»),
   * lo que no se pudo aplicar, las descargas y las piezas que no bajaron. Se
   * apilan sin taparse y se pueden cerrar.
   */
  interface Props {
    session: DesignSession;
    /** Cuánto subir los avisos para no quedar bajo la hoja del teléfono (px). */
    lift: number;
    /** Deshace el último paso (el del taller, que también suelta la selección). */
    onUndo: () => void;
    /** Abre el panel de pasajeros (cuando lo que impide aplicar es una masa). */
    onShowPassengers: () => void;
    downloadNotice: DownloadNotice | null;
    showDownload: boolean;
    onDismissDownload: () => void;
    /** Hay un dictamen: el aviso del informe solo tiene sentido con uno. */
    hasResult: boolean;
    /** Avisos de descarga fallida que no se muestran (cerrarlos los oculta). */
    hiddenErrors: { guide: boolean; report: boolean };
    onOpenGuide: () => void;
    onOpenReport: () => void;
  }

  let {
    session,
    lift,
    onUndo,
    onShowPassengers,
    downloadNotice,
    showDownload,
    onDismissDownload,
    hasResult,
    hiddenErrors = $bindable(),
    onOpenGuide,
    onOpenReport
  }: Props = $props();

  const { guide, report } = workshopParts;

  /** Lo recién aplicado: «Deshacer» vale mientras el diseño siga siendo ese. */
  let applied = $state.raw<{ message: string; revision: Revision } | null>(null);
  /** Lo que no se pudo aplicar, y por qué; se va con el próximo cambio del diseño. */
  let refused = $state.raw<{ message: string; mass: boolean; revision: Revision } | null>(null);
  let element: HTMLElement | undefined = $state();

  /**
   * Avisa algo recién aplicado. Con `focus` (se aplicó con el teclado desde un
   * panel que se cierra), el foco pasa a «Deshacer» en lugar de perderse.
   */
  export async function announce(message: string, focus = false) {
    refused = null;
    applied = { message, revision: session.revision };
    if (!focus) return;
    await tick();
    element?.querySelector<HTMLElement>('[role="status"] button')?.focus();
  }

  /** Avisa que no se pudo aplicar, con el motivo de la sesión. */
  export function refuse(subject: string) {
    applied = null;
    refused = { message: `No se aplicó ${subject}: ${session.errorMessage}`, mass: session.errorField === "mass", revision: session.revision };
  }

  /** «Deshacer» del aviso: solo si el diseño sigue siendo el aplicado (si no, desharía otra cosa). */
  function undo() {
    if (!applied || !sameRevision(applied.revision, session.revision)) return;
    applied = null;
    onUndo();
  }

  // Cualquier otro cambio del diseño (o deshacerlo) quita los avisos de lo aplicado.
  $effect(() => {
    const current = session.revision;
    if (applied && !sameRevision(applied.revision, current)) applied = null;
    if (refused && !sameRevision(refused.revision, current)) refused = null;
  });
</script>

<div class="anchor" bind:this={element}>
  <Notices {lift}>
    {#if applied}
      {#key applied}
        <UndoToast message={applied.message} onUndo={undo} onDismiss={() => (applied = null)} />
      {/key}
    {/if}
    {#if refused}
      <LoadError
        floating
        message={refused.message}
        hint=""
        actionLabel={refused.mass ? "Ver pasajeros" : undefined}
        onRetry={refused.mass ? onShowPassengers : undefined}
        onDismiss={() => (refused = null)}
      />
    {/if}
    {#if downloadNotice && showDownload}
      <DownloadStatus notice={downloadNotice} onDismiss={onDismissDownload} />
    {/if}
    {#if guide.promise && !hiddenErrors.guide}
      {#await guide.promise catch error}
        <LoadError
          floating
          message="No se pudo descargar la guía."
          onRetry={() => { guide.retry(error); onOpenGuide(); }}
          onDismiss={() => (hiddenErrors = { ...hiddenErrors, guide: true })}
        />
      {/await}
    {/if}
    {#if hasResult && report.promise && !hiddenErrors.report}
      {#await report.promise catch error}
        <LoadError
          floating
          message="No se pudo descargar el informe."
          onRetry={() => { report.retry(error); onOpenReport(); }}
          onDismiss={() => (hiddenErrors = { ...hiddenErrors, report: true })}
        />
      {/await}
    {/if}
  </Notices>
</div>

<style>
  /* Sin caja propia: `Notices` se ubica respecto del área del lienzo. */
  .anchor {
    display: contents;
  }
</style>
