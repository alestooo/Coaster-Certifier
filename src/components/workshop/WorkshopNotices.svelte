<script lang="ts" module>
  /** Lo que dura el aviso de lo aplicado si no se lo toca (ms): el tiempo de arrepentirse. */
  export const UNDO_NOTICE_MS = 8000;
  /** Lo que dura el aviso de un rechazo o de que volvió a aprobar (ms). */
  const VERDICT_NOTICE_MS = 8000;
  const APPROVED_NOTICE_MS = 4000;
</script>

<script lang="ts">
  import { tick, untrack } from "svelte";
  import Notices from "./Notices.svelte";
  import Toast from "../ui/Toast.svelte";
  import DownloadStatus from "../lab/DownloadStatus.svelte";
  import { workshopParts } from "../../lib/workshop-parts";
  import { verdictChange, verdictNoticeKey } from "../../lib/verdict-notice";
  import { sameRevision, type DesignSession, type Revision } from "../../lib/design-session.svelte";
  import type { AuditReport } from "../../lib/audit";
  import type { DownloadNotice } from "../lab/download-notice";

  /**
   * Avisos del taller sobre el lienzo, todos con el mismo aviso (`Toast`): lo
   * recién aplicado (con «Deshacer»), lo que no se pudo aplicar, el motivo de
   * un rechazo (el botón del dictamen solo dice «Rechazado»), las descargas y
   * las piezas que no bajaron. Se apilan sin taparse y se pueden cerrar.
   */
  interface Props {
    session: DesignSession;
    /** Deshace el último paso (el del taller, que también suelta la selección). */
    onUndo: () => void;
    /** Abre el panel de pasajeros (cuando lo que impide aplicar es una masa). */
    onShowPassengers: () => void;
    downloadNotice: DownloadNotice | null;
    showDownload: boolean;
    onDismissDownload: () => void;
    /** El dictamen del último diseño auditado, o null mientras no hay uno. */
    report: AuditReport | null;
    /** El dictamen es del diseño a la vista (no se está auditando ni hay un valor inválido). */
    current: boolean;
    /** Durante un gesto o el recorrido guiado, el dictamen no se avisa (se avisa al terminar). */
    quiet: boolean;
    /** Abre el primer problema del dictamen. */
    onShowIssue: () => void;
    /** Avisos de descarga fallida que no se muestran (cerrarlos los oculta). */
    hiddenErrors: { guide: boolean; report: boolean };
    onOpenGuide: () => void;
    onOpenReport: () => void;
    /** El medidor de fuerza g está a la vista (debajo de «Vista»): los avisos van debajo de él. */
    belowGauge: boolean;
  }

  let {
    session,
    onUndo,
    onShowPassengers,
    downloadNotice,
    showDownload,
    onDismissDownload,
    report,
    current,
    quiet,
    onShowIssue,
    hiddenErrors = $bindable(),
    onOpenGuide,
    onOpenReport,
    belowGauge
  }: Props = $props();

  const { guide, report: reportPart } = workshopParts;

  /** Lo recién aplicado: «Deshacer» vale mientras el diseño siga siendo ese. */
  let applied = $state.raw<{ title: string; detail: string[]; revision: Revision } | null>(null);
  /** Lo que no se pudo aplicar, y por qué; se va con el próximo cambio del diseño. */
  let refused = $state.raw<{ title: string; reason: string; mass: boolean; revision: Revision } | null>(null);
  /** El último cambio de dictamen avisado. */
  let verdictNote = $state.raw<{ approved: boolean; title: string; detail: string[] } | null>(null);
  /** Clave del último dictamen visto (`undefined`: todavía ninguno). */
  let lastVerdict: string | null | undefined = undefined;
  let element: HTMLElement | undefined = $state();

  /**
   * Avisa algo recién aplicado, con lo que cambió. Con `focus` (se aplicó con
   * el teclado desde un panel que se cierra), el foco pasa a «Deshacer» en
   * lugar de perderse.
   */
  export async function announce(title: string, detail: string[], focus = false) {
    refused = null;
    applied = { title, detail, revision: session.revision };
    if (!focus) return;
    await tick();
    element?.querySelector<HTMLElement>('[role="status"] button')?.focus();
  }

  /** Avisa que no se pudo aplicar, con el motivo de la sesión. */
  export function refuse(subject: string) {
    applied = null;
    refused = { title: `No se aplicó ${subject}`, reason: session.errorMessage, mass: session.errorField === "mass", revision: session.revision };
  }

  /** Avisa que un doble clic no pudo agregar un punto; se va con el próximo cambio del diseño. */
  export function refusePoint(reason: string) {
    refused = { title: "No se pudo agregar el punto", reason, mass: false, revision: session.revision };
  }

  /** «Deshacer» del aviso: solo si el diseño sigue siendo el aplicado (si no, desharía otra cosa). */
  function undo() {
    if (!applied || !sameRevision(applied.revision, session.revision)) return;
    applied = null;
    onUndo();
  }

  // Cualquier otro cambio del diseño (o deshacerlo) quita los avisos de lo aplicado.
  $effect(() => {
    const revision = session.revision;
    if (applied && !sameRevision(applied.revision, revision)) applied = null;
    if (refused && !sameRevision(refused.revision, revision)) refused = null;
  });

  // Un rechazo nuevo (o con otro motivo) se avisa una vez, al terminar el gesto; volver a aprobar lo quita.
  $effect(() => {
    if (!report || !current || quiet) return;
    const key = verdictNoticeKey(report);
    const change = verdictChange(lastVerdict, key);
    lastVerdict = key;
    if (!change) return;
    untrack(() => {
      if (change === "rejected") verdictNote = { approved: false, title: report.title, detail: [report.headline] };
      // Lo aplicado ya lo dice su aviso: no se repite.
      else verdictNote = applied ? null : { approved: true, title: "Aprobado", detail: ["Cumple todas las condiciones de diseño."] };
    });
  });
</script>

<div class="anchor" bind:this={element}>
  <Notices {belowGauge}>
    {#if applied}
      {#key applied}
        <Toast tone="success" title={applied.title} detail={applied.detail} action={{ label: "Deshacer", run: undo }} duration={UNDO_NOTICE_MS} onDismiss={() => (applied = null)} />
      {/key}
    {/if}
    {#if refused}
      {#key refused}
        <Toast
          tone="error"
          title={refused.title}
          detail={[refused.reason]}
          action={refused.mass ? { label: "Ver pasajeros", run: onShowPassengers } : undefined}
          onDismiss={() => (refused = null)}
        />
      {/key}
    {/if}
    {#if verdictNote}
      {#key verdictNote}
        <!-- El botón del dictamen ya lo anuncia: el aviso no lo repite en voz alta. -->
        <Toast
          tone={verdictNote.approved ? "success" : "error"}
          title={verdictNote.title}
          detail={verdictNote.detail}
          action={verdictNote.approved ? undefined : { label: "Ver problema", run: () => { verdictNote = null; onShowIssue(); } }}
          duration={verdictNote.approved ? APPROVED_NOTICE_MS : VERDICT_NOTICE_MS}
          announce={false}
          onDismiss={() => (verdictNote = null)}
        />
      {/key}
    {/if}
    {#if downloadNotice && showDownload}
      <DownloadStatus notice={downloadNotice} onDismiss={onDismissDownload} />
    {/if}
    {#if guide.promise && !hiddenErrors.guide}
      {#await guide.promise catch error}
        <Toast
          tone="error"
          title="No se pudo descargar la guía."
          detail={["Revisá la conexión y probá de nuevo."]}
          action={{ label: "Reintentar", run: () => { guide.retry(error); onOpenGuide(); } }}
          onDismiss={() => (hiddenErrors = { ...hiddenErrors, guide: true })}
        />
      {/await}
    {/if}
    {#if report && reportPart.promise && !hiddenErrors.report}
      {#await reportPart.promise catch error}
        <Toast
          tone="error"
          title="No se pudo descargar el informe."
          detail={["Revisá la conexión y probá de nuevo."]}
          action={{ label: "Reintentar", run: () => { reportPart.retry(error); onOpenReport(); } }}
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
