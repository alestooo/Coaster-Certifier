<script lang="ts">
  import type { FixChange } from "../../lib/fix-text";
  import SidePanel from "./SidePanel.svelte";
  import SelectionPanel from "./SelectionPanel.svelte";
  import ElementPanel from "./ElementPanel.svelte";
  import ElementActions from "./ElementActions.svelte";
  import LiftControls from "./LiftControls.svelte";
  import EstimatePanel from "./EstimatePanel.svelte";
  import OptimizePanel from "./OptimizePanel.svelte";
  import RulesPanel from "./RulesPanel.svelte";
  import VerdictPanel from "../lab/VerdictPanel.svelte";
  import LoadError from "../LoadError.svelte";
  import { PANEL_TITLES, type PanelMode } from "../../lib/panel";
  import { FIELD_GROUPS } from "../../lib/field-definitions";
  import { workshopParts } from "../../lib/workshop-parts";
  import { designKey } from "../../lib/design-key";
  import { SEATS_PER_CART } from "../../game/passengers";
  import { formatNumber } from "../../ui/format";
  import type { DesignSession } from "../../lib/design-session.svelte";
  import type { FixSearch } from "../../lib/fix-search.svelte";
  import type { OptimizerJob } from "../../lib/optimizer.svelte";
  import type { AuditResult } from "../../lib/live-audit.svelte";
  import type { AreaId, AreaInsight, AuditReport, PlainIssue } from "../../lib/audit";
  import type { DownloadItem } from "../../lib/report/exporter";
  import type { SimulationConfig } from "../../lib/types";

  /**
   * El panel derecho del taller (la hoja en el teléfono): uno solo a la vez.
   * El taller decide cuál y guarda el estado; acá se arma cada panel con lo
   * que necesita y se avisan sus acciones.
   */
  interface Props {
    panel: PanelMode;
    session: DesignSession;
    result: AuditResult | null;
    report: AuditReport | null;
    selectedArea: AreaId | null;
    selectedElement: number | null;
    /** Configuración con su trazado por elementos y la masa real del tren. */
    elementConfig: SimulationConfig;
    /** El problema abierto (panel «Problema») y desde dónde se abrió. */
    openedIssue: PlainIssue | null;
    issueFrom: "pin" | "verdict";
    /** Vista previa de una corrección y del resultado del optimizador. */
    ghost: SimulationConfig | null;
    optimizerGhost: SimulationConfig | null;
    fixes: FixSearch;
    optimizer: OptimizerJob;
    downloads: readonly DownloadItem[];
    onSheet: (height: number) => void;
    onClose: () => void;
    onCloseIssue: () => void;
    onBackToVerdict: () => void;
    onShowIssue: (index: number) => void;
    onOpenReport: () => Promise<boolean>;
    onOptimize: () => void;
    onSelectElement: (index: number | null) => void;
    onApply: (config: SimulationConfig, kind: "fix" | "optimization", changes: readonly FixChange[]) => void;
    onGesture: (active: boolean) => void;
  }

  let {
    panel,
    session,
    result,
    report,
    selectedArea,
    selectedElement,
    elementConfig,
    openedIssue,
    issueFrom,
    ghost = $bindable(),
    optimizerGhost = $bindable(),
    fixes,
    optimizer,
    downloads,
    onSheet,
    onClose,
    onCloseIssue,
    onBackToVerdict,
    onShowIssue,
    onOpenReport,
    onOptimize,
    onSelectElement,
    onApply,
    onGesture
  }: Props = $props();

  /** Piezas que viajan aparte (ver `lib/workshop-parts`). */
  const { passengerEditor, issuePanel: issuePanelModule } = workshopParts;

  let issueSide = $state<SidePanel>();
  let selectionGroup = $derived(FIELD_GROUPS.find(group => group.id === selectedArea));

  /** Lleva el foco al título del panel del problema (el que lo abrió desaparece o queda lejos). */
  export function focusIssueTitle() {
    issueSide?.focusTitle();
  }

  /** Lectura del dictamen para un loop o una colina elegidos. */
  function elementInsight(index: number): AreaInsight | null {
    const element = elementConfig.track[index];
    if (element?.type === "point" && element.loop) return report?.areas.loop ?? null;
    if (element?.type === "hill") return report?.areas.hill ?? null;
    if (element?.type === "booster" || element?.type === "trim") return report?.areas.zone ?? null;
    return null;
  }

  /** Título del panel de un elemento: «Loop», «Punto 3 de 6», «Colina», «Recta final». */
  function elementTitle(index: number): string {
    const track = elementConfig.track;
    const element = track[index];
    const ordinal = (match: (candidate: (typeof track)[number]) => boolean, base: string) => {
      const all = track.filter(match);
      return all.length > 1 ? `${base} ${track.slice(0, index + 1).filter(match).length}` : base;
    };

    if (element?.type === "point" && element.loop) return ordinal(candidate => candidate.type === "point" && !!candidate.loop, "Loop");
    if (element?.type === "hill") return ordinal(candidate => candidate.type === "hill", "Colina");
    if (element?.type === "booster") return ordinal(candidate => candidate.type === "booster", "Lanzador");
    if (element?.type === "trim") return ordinal(candidate => candidate.type === "trim", "Frenos de ajuste");
    if (element?.type === "end") return "Recta final";
    return `Punto ${index + 1} de ${track.length}`;
  }
</script>

<div class="panel-area">
  {#if panel === "selection" && selectedElement !== null}
    <SidePanel {onSheet} title={elementTitle(selectedElement)} {onClose}>
      <ElementPanel index={selectedElement} config={elementConfig} insight={elementInsight(selectedElement)} onTrack={track => session.setTrack(track)} {onGesture} />
      <!-- En el teléfono no hay lugar para el menú sobre la pista: sus acciones van acá, en la hoja. -->
      <div class="sheet-actions">
        <ElementActions config={elementConfig} index={selectedElement} onTrack={(track, step) => session.setTrack(track, { step })} onSelect={onSelectElement} />
      </div>
    </SidePanel>
  {:else if panel === "selection" && selectedArea}
    <SidePanel {onSheet} title={selectionGroup?.title ?? PANEL_TITLES.selection} subtitle={selectionGroup?.points ?? ""} {onClose}>
      <SelectionPanel
        area={selectedArea}
        draft={session.draft}
        {report}
        errorField={session.errorField}
        errorMessage={session.errorMessage}
        onPatch={patch => session.patch(patch)}
        {onGesture}
      />
      {#if selectedArea === "start"}
        <LiftControls config={elementConfig} onTrack={(track, step) => session.setTrack(track, { step })} {onGesture} />
      {/if}
    </SidePanel>
  {:else if panel === "verdict"}
    <SidePanel {onSheet} title={PANEL_TITLES.verdict} {onClose}>
      <VerdictPanel {result} status={session.audit.status} {onShowIssue} {onOpenReport} {downloads} {onOptimize} />
    </SidePanel>
  {:else if panel === "issue" && openedIssue && result}
    <SidePanel
      bind:this={issueSide}
      {onSheet}
      title={openedIssue.title}
      label={`${PANEL_TITLES.issue}: ${openedIssue.title}`}
      subtitle={`a los ${formatNumber(openedIssue.time, 1)} s`}
      back={issueFrom === "verdict" ? { label: PANEL_TITLES.verdict, onBack: onBackToVerdict } : undefined}
      onClose={onCloseIssue}
    >
      <!-- El contenido del problema viaja aparte (ver lib/workshop-parts). -->
      {#await issuePanelModule.promise}
        <p class="loading">Cargando el problema…</p>
      {:then module}
        {#if module}
          <module.default
            issue={openedIssue}
            {result}
            {fixes}
            {ghost}
            onPreview={(config: SimulationConfig | null) => (ghost = config)}
            onApply={(config: SimulationConfig, changes: readonly FixChange[]) => onApply(config, "fix", changes)}
          />
        {/if}
      {:catch error}
        <LoadError message="No se pudieron descargar las correcciones." onRetry={() => issuePanelModule.retry(error)} />
      {/await}
    </SidePanel>
  {:else if panel === "rules"}
    <SidePanel {onSheet} title={PANEL_TITLES.rules} {onClose}>
      <RulesPanel draft={session.draft} errorField={session.errorField} errorMessage={session.errorMessage} onPatch={patch => session.patch(patch)} {onGesture} />
    </SidePanel>
  {:else if panel === "estimate"}
    <SidePanel {onSheet} title={PANEL_TITLES.estimate} {onClose}>
      <EstimatePanel {result} seats={session.cartCount * SEATS_PER_CART} />
    </SidePanel>
  {:else if panel === "optimize"}
    <SidePanel {onSheet} title={PANEL_TITLES.optimize} {onClose}>
      <OptimizePanel
        job={optimizer}
        {result}
        draftKey={designKey(session.preview?.config ?? session.draft)}
        ghost={optimizerGhost}
        onPreview={config => (optimizerGhost = config)}
        onApply={(config, changes) => {
          optimizerGhost = null;
          onApply(config, "optimization", changes);
        }}
      />
    </SidePanel>
  {:else if panel === "passengers"}
    <SidePanel {onSheet} title={PANEL_TITLES.passengers} {onClose}>
      <!-- El editor de avatares se carga recién cuando se abre el panel. -->
      {#await passengerEditor.promise}
        <p class="loading">Cargando pasajeros…</p>
      {:then editor}
        {#if editor}
          <editor.default
            passengers={session.passengers}
            cartMass={session.cartMass}
            trainCars={session.cartCount}
            error={session.errorField === "mass" ? session.errorMessage : ""}
            onChange={next => session.setPassengers(next)}
            onCartMass={value => session.setCartMass(value)}
            onTrainCars={value => session.setTrainCars(value)}
          />
        {/if}
      {:catch error}
        <LoadError message="No se pudieron cargar los pasajeros." onRetry={() => passengerEditor.retry(error)} />
      {/await}
    </SidePanel>
  {/if}
</div>

<style>
  .panel-area {
    grid-area: panel;
    display: flex;
    min-height: 0;
  }

  .loading {
    margin: 0;
    font-size: 12.5px;
    color: var(--muted);
  }

  .sheet-actions {
    display: none;
  }

  @media (max-width: 700px) {
    .sheet-actions {
      display: block;
      margin-top: var(--space-3);
      padding-top: var(--space-2);
      border-top: 1px solid var(--border);
    }
  }
</style>
