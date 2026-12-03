<script lang="ts">
  import { endedRejected } from "../lib/run-status";
  import { onDestroy, onMount, tick, untrack } from "svelte";

  import WorkshopBar from "../components/workshop/WorkshopBar.svelte";
  import Stage from "../components/workshop/Stage.svelte";
  import SidePanel from "../components/workshop/SidePanel.svelte";
  import SelectionPanel from "../components/workshop/SelectionPanel.svelte";
  import ElementPanel from "../components/workshop/ElementPanel.svelte";
  import ElementActions from "../components/workshop/ElementActions.svelte";
  import LiftControls from "../components/workshop/LiftControls.svelte";
  import EstimatePanel from "../components/workshop/EstimatePanel.svelte";
  import OptimizePanel from "../components/workshop/OptimizePanel.svelte";
  import Tour from "../components/workshop/Tour.svelte";
  import { tourSeen, type WorkshopScene } from "../lib/tour";
  import { GuidedTour } from "../lib/guided-tour.svelte";
  import { SEATS_PER_CART } from "../game/passengers";
  import RulesPanel from "../components/workshop/RulesPanel.svelte";
  import TelemetryDrawer from "../components/workshop/TelemetryDrawer.svelte";
  import { DEFAULT_CHART_VIEW, type ChartView } from "../ui/charts/chart-spec.js";
  import { chartsOpenByDefault } from "../lib/chart-layout";
  import ShortcutsDialog from "../components/workshop/ShortcutsDialog.svelte";
  import VerdictPanel from "../components/lab/VerdictPanel.svelte";
  import LoadError from "../components/LoadError.svelte";
  import WorkshopNotices from "../components/workshop/WorkshopNotices.svelte";
  import type { DownloadNotice } from "../components/lab/download-notice";
  import { createReportExporter } from "../lib/report/exporter";
  import { PANEL_TITLES, type PanelMode } from "../components/workshop/panel";

  import { DesignSession, sameRevision, type Revision } from "../lib/design-session.svelte";
  import { FixSearch } from "../lib/fix-search.svelte";
  import type { AuditResult } from "../lib/live-audit.svelte";
  import { LazyDialog } from "../lib/lazy-dialog";
  import { workshopParts, prefetchWorkshopParts } from "../lib/workshop-parts";
  import { whenIdle } from "../lib/idle";
  import { FIELD_GROUPS, visibleGroups } from "../lib/field-definitions";
  import type { AreaId } from "../lib/audit";
  import { mapName, type MapId, mapTemplate } from "../game/maps";
  import type { Passenger } from "../game/passengers";
  import { DEFAULT_CONFIG } from "../physics/index.js";
  import { formatNumber } from "../ui/format";
  import { designKey } from "../lib/design-key";
  import { OptimizerJob } from "../lib/optimizer.svelte";
  import type { SimulationConfig } from "../lib/types";


  interface Props {
    passengers: Passenger[];
    /** Falso mientras el taller queda oculto detrás del menú: no atiende atajos de teclado. */
    active?: boolean;
    onHome: () => void;
    /** Créditos: el diálogo es el mismo del menú principal. */
    onCredits: () => void;
  }

  let { passengers: initialPassengers, active = true, onHome, onCredits }: Props = $props();


  // Se entra al trazado del anexo con los valores del anexo.
  const session = new DesignSession(
    { ...DEFAULT_CONFIG, ...mapTemplate("reference") },
    untrack(() => initialPassengers)
  );

  let panel = $state<PanelMode | null>(null);
  let selectedArea = $state<AreaId | null>(null);
  /** Punto elegido del trazado personalizado (se edita en el lienzo y en el panel). */
  let selectedElement = $state<number | null>(null);
  /** Alto con el que la hoja del panel tapa el lienzo en el teléfono. */
  let sheetHeight = $state(0);
  // Las gráficas arrancan abiertas en una ventana ancha y alta; en el teléfono o en una ventana baja, cerradas.
  let telemetryOpen = $state(typeof window === "undefined" || chartsOpenByDefault(window.innerWidth, window.innerHeight));
  /** Problema abierto sobre la pista, corrección en vista previa y aviso al terminar rechazado. */
  let openIssue = $state<number | null>(null);
  /** De dónde se abrió el problema: desde el Dictamen, el panel ofrece «‹ Dictamen». */
  let issueFrom = $state<"pin" | "verdict">("pin");
  /** El diseño y el dictamen del problema abierto: si cambia cualquiera de los dos, se cierra. */
  let issueOrigin: { revision: Revision; result: AuditResult } | null = null;
  let issueSide = $state<SidePanel>();
  let ghost = $state.raw<SimulationConfig | null>(null);
  /** La Vista abierta y fija mientras el recorrido guiado la explica. */
  let viewHeld = $state(false);

  /** Deja el taller en `scene`: un solo panel o una selección, las gráficas y la Vista. */
  function arrange(scene: WorkshopScene) {
    if (scene.selectedElement !== null) selectElement(scene.selectedElement);
    else if (scene.selectedArea !== null) select(scene.selectedArea);
    else if (scene.panel === null || scene.panel === "selection") {
      if (panel !== null) closePanel();
    } else if (panel !== scene.panel) openPanel(scene.panel);
    telemetryOpen = scene.chartsOpen;
    viewHeld = scene.viewHeld;
  }

  /** Recorrido guiado: se ofrece una vez, cuando llega el primer dictamen; después, desde la Ayuda. */
  const tour = new GuidedTour({
    current: () => ({ panel, selectedArea, selectedElement, chartsOpen: telemetryOpen, time: playback.time }),
    hasIssue: () => openIssue !== null,
    closeIssue: () => void closeIssue(false),
    arrange,
    track: () => session.config.track,
    pause: () => playback.pause(),
    toStart: () => playback.toStart(),
    seek: time => playback.seek(time),
    viewSnapshot: () => stage.viewSnapshot(),
    fitView: () => stage.fitView(),
    restoreView: view => void stage.restoreView(view),
    // Dos cuadros: el panel que entra ya está ubicado cuando el recorrido mide.
    settle: () => tick().then(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))))
  });
  let tourOffered = false;
  $effect(() => {
    if (tourOffered || !result) return;
    tourOffered = true;
    if (!tourSeen()) untrack(() => tour.start());
  });

  /** Al cerrar, el foco va al (?), que lo vuelve a abrir. */
  async function closeTour() {
    tour.close();
    await tick();
    document.querySelector<HTMLElement>('[data-tour="help"]')?.focus();
  }

  /** El optimizador vive con el taller: su búsqueda sigue aunque se cierre el panel. */
  const optimizer = new OptimizerJob();
  /** Resultado del optimizador que se previsualiza (solo con su panel abierto). */
  let optimizerGhost = $state.raw<SimulationConfig | null>(null);
  let notices: WorkshopNotices;
  /** Eje de las gráficas y magnitudes de la personalizada: el panel y las descargas de gráficas los comparten. */
  let chartView = $state.raw<ChartView>(DEFAULT_CHART_VIEW);
  /** Alto de las gráficas: la hoja del teléfono las tapa antes de tapar el lienzo. */
  let telemetryHeight = $state(0);
  let ping = $state(false);
  let pingTimer: ReturnType<typeof setTimeout> | null = null;

  const fixes = new FixSearch();
  const PING_MS = 2000;

  /** Piezas que viajan aparte (ver `lib/workshop-parts`). */
  const { passengerEditor, report: reportModule, guide: guideModule, issuePanel: issuePanelModule } = workshopParts;
  /** Sin `requestIdleCallback`, las piezas se precargan a este tiempo de abrir el taller. */
  const PREFETCH_FALLBACK_MS = 2000;

  // Con el taller a la vista, el resto baja en reposo: abre al instante y no depende de la red después.
  onMount(() => whenIdle(prefetchWorkshopParts, PREFETCH_FALLBACK_MS));

  let stage: Stage;
  let shortcuts: ShortcutsDialog;
  /** La guía y el informe viajan aparte: se descargan y se abren apenas se montan. */
  const guideDialog = new LazyDialog(guideModule);
  const reportDialog = new LazyDialog(reportModule);

  /**
   * Avisos de descarga fallida que no se muestran: arrancan ocultos (si falla la precarga en
   * reposo nadie pidió nada) y pedir la pieza los vuelve a mostrar; cerrarlos los oculta.
   */
  let hiddenErrors = $state({ guide: true, report: true });

  function openReport() {
    hiddenErrors = { ...hiddenErrors, report: false };
    return reportDialog.open();
  }

  function openGuide() {
    hiddenErrors = { ...hiddenErrors, guide: false };
    return guideDialog.open();
  }

  let playback = $derived(session.playback);
  let result = $derived(session.audit.result);
  // Sin dictamen no hay informe que montar: un pedido de abrirlo que esperaba se suelta.
  $effect(() => {
    if (!result) reportDialog.cancel();
  });

  /** Aviso de la descarga en curso o de la última que falló (con «Reintentar»). */
  let downloadNotice = $state<DownloadNotice | null>(null);
  /** El informe abierto es modal: el aviso va dentro de él y no en el taller. */
  let reportOpen = $state(false);

  /** Las descargas del dictamen y del informe, siempre del último diseño auditado. */
  const exporter = createReportExporter({
    result: () => session.audit.result,
    passengers: audited => session.passengersFor(audited.key),
    onError: (message, retry) => (downloadNotice = { kind: "error", message, retry }),
    onProgress: label => {
      if (label) downloadNotice = { kind: "progress", message: label };
      else if (downloadNotice?.kind === "progress") downloadNotice = null;
    },
    chartView: () => chartView
  });

  // Al abrir el Dictamen se precarga el motor del PDF: la descarga sale enseguida y sin red.
  $effect(() => {
    if (panel === "verdict") exporter.preload();
  });
  let report = $derived(result?.report ?? null);
  /** El problema del panel «Problema», del dictamen vigente. */
  let openedIssue = $derived(openIssue !== null && report ? (report.issues[openIssue] ?? null) : null);
  let passengerSummary = $derived(
    `${session.passengers.length} ${session.passengers.length === 1 ? "pasajero" : "pasajeros"} · ${formatNumber(session.config.mass, 0)} kg`
  );
  let selectionGroup = $derived(FIELD_GROUPS.find(group => group.id === selectedArea));

  /**
   * Configuración con su trazado por elementos (el borrador, o la vigente mientras se vuelve a derivar) y la
   * masa real del tren: la del borrador no sigue a los pasajeros (se suma recién al simular).
   */
  let elementConfig = $derived({ ...(session.draft.track ? session.draft : session.config), mass: session.config.mass, trainCars: session.config.trainCars });

  // Un elemento que ya no existe (otro recorrido, elemento borrado o deshecho) deja de estar elegido.
  $effect(() => {
    const index = selectedElement;
    if (index === null) return;

    if (index <= 0 || index >= elementConfig.track.length) {
      untrack(() => selectElement(null));
    }
  });

  /** Lectura del dictamen para un loop o una colina elegidos. */
  function elementInsight(index: number) {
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

  // Una selección que el recorrido nuevo ya no tiene (p. ej. el loop en «Línea») se descarta.
  $effect(() => {
    const area = selectedArea;
    if (!area) return;

    if (!visibleGroups(session.draft).some(group => group.id === area)) {
      // La cámara estaba encuadrando esa parte: vuelve al encuadre completo.
      untrack(() => {
        stage?.leaveFocus();
        clearSelection();
      });
    }
  });

  /** Cierra el problema abierto, su panel y su vista previa (sin mover el foco). */
  function dropIssue() {
    issueOrigin = null;
    if (openIssue === null && !ghost && panel !== "issue") return;
    openIssue = null;
    ghost = null;
    if (panel === "issue") panel = null;
  }

  // Otro panel (o ninguno) en lugar del problema: el problema y su vista previa se van con él.
  $effect(() => {
    if (panel !== "issue" && openIssue !== null) {
      untrack(() => {
        openIssue = null;
        ghost = null;
      });
    }
  });

  // Cualquier cambio del diseño (o un dictamen nuevo) cierra el problema abierto y su vista previa.
  // Una corrección que no se pudo aplicar no cambia nada: el problema sigue abierto.
  $effect(() => {
    const current = session.revision;
    const audited = result;
    untrack(() => {
      if (issueOrigin && (!sameRevision(current, issueOrigin.revision) || audited !== issueOrigin.result)) dropIssue();
    });
  });

  // Empezar a reproducir también lo cierra; que la reproducción termine, no.
  $effect(() => {
    if (playback.playing) untrack(dropIssue);
  });

  // Si la reproducción llega al final de un recorrido rechazado, el pin avisa dónde.
  $effect(() => {
    if (playback.endings === 0) return;
    const status = untrack(() => (playback.ready ? result?.final.status : undefined));
    if (!status || !endedRejected(status)) return;

    untrack(() => {
      ping = true;
      if (pingTimer) clearTimeout(pingTimer);
      pingTimer = setTimeout(() => (ping = false), PING_MS);
    });
  });

  onDestroy(() => {
    optimizer.stop();
    session.destroy();
    fixes.stop();
    if (pingTimer) clearTimeout(pingTimer);
  });

  /** Cierra el problema abierto, su panel y su vista previa; devuelve el foco a su pin. */
  async function closeIssue(returnFocus = true) {
    const index = openIssue;
    openIssue = null;
    ghost = null;
    if (panel === "issue") panel = null;

    if (!returnFocus || index === null) return;
    await tick();
    document.querySelectorAll<HTMLElement>(".marker .pin")[index]?.focus();
  }

  /** Abre el panel «Problema» de un incumplimiento (desde su pin o desde la lista del Dictamen). */
  async function openIssuePanel(index: number, from: "pin" | "verdict") {
    // Mientras se audita, los problemas a la vista son del diseño anterior.
    if (session.audit.status !== "ready" || !result) return;
    if (panel === "selection") stage.leaveFocus();
    selectedArea = null;
    selectedElement = null;
    ghost = null;
    openIssue = index;
    issueFrom = from;
    issueOrigin = { revision: session.revision, result };
    panel = "issue";
    void issuePanelModule.load();
    // El que lo abrió (un problema del Dictamen) desaparece o queda lejos (el pin): el foco va al panel.
    await tick();
    issueSide?.focusTitle();
  }

  /** «‹ Dictamen»: vuelve a la lista, con el foco en el problema que se miraba. */
  async function backToVerdict() {
    const index = openIssue;
    panel = "verdict";
    await tick();
    if (index !== null) document.querySelectorAll<HTMLElement>('ul[aria-label="Incumplimientos"] button')[index]?.focus();
  }

  function clearSelection() {
    selectedArea = null;
    selectedElement = null;
    if (panel === "selection") panel = null;
  }

  function selectElement(index: number | null) {
    if (index === null) {
      if (selectedElement !== null) clearSelection();
      return;
    }

    selectedArea = null;
    selectedElement = index;
    panel = "selection";
  }

  function select(area: AreaId | null) {
    if (!area) {
      clearSelection();
      return;
    }

    selectedArea = area;
    selectedElement = null;
    panel = "selection";
  }

  function openPanel(mode: Exclude<PanelMode, "selection">) {
    if (panel === mode) {
      closePanel();
      return;
    }

    if (panel === "selection") stage.leaveFocus();
    selectedArea = null;
    selectedElement = null;
    if (mode === "passengers") void passengerEditor.load();
    panel = mode;
  }

  function closePanel() {
    if (panel === "selection") {
      selectedArea = null;
      selectedElement = null;
      stage.leaveFocus();
    }

    panel = null;
  }

  function chooseTemplate(mapId: MapId) {
    closePanel();
    session.loadTemplate(mapId);
  }

  const gesture = (active: boolean) => (active ? session.beginGesture() : session.endGesture());

  function isTyping(target: EventTarget | null): boolean {
    if (target instanceof HTMLTextAreaElement) return true;
    return target instanceof HTMLInputElement && !["range", "radio", "checkbox", "button"].includes(target.type);
  }

  function onKeydown(event: KeyboardEvent) {
    if (!active) return;

    const openDialog = document.querySelector("dialog[open]");
    const blocked = !!openDialog || !!document.querySelector(":popover-open");

    if (blocked || event.defaultPrevented) return;

    const typing = isTyping(event.target);

    if (event.key === "Escape") {
      if (typing) {
        (event.target as HTMLElement).blur();
        return;
      }
      if (openIssue !== null) {
        event.preventDefault();
        closeIssue();
        return;
      }
      if (panel) {
        event.preventDefault();
        closePanel();
      }
      return;
    }

    if (event.key === " " && !typing && (event.target === document.body || event.target instanceof HTMLCanvasElement)) {
      event.preventDefault();
      playback.toggle();
      return;
    }

    if (!(event.ctrlKey || event.metaKey) || event.altKey || typing) return;

    const key = event.key.toLowerCase();

    if (key === "z" && !event.shiftKey) {
      event.preventDefault();
      undo();
    } else if ((key === "z" && event.shiftKey) || key === "y") {
      event.preventDefault();
      redo();
    }
  }

  /**
   * Deshacer y rehacer sueltan el punto elegido: se guarda por posición, y con
   * los puntos de otro paso del historial esa posición es otro punto.
   */
  function undo() {
    selectElement(null);
    session.undo();
  }

  /**
   * Aplica un diseño propuesto y avisa con «Deshacer»; si no se puede (una
   * masa fuera de rango), avisa por qué y no cambia nada. Aplicado con el
   * teclado desde el panel del problema (que se cierra), el foco va a «Deshacer».
   */
  function applyWithNotice(config: SimulationConfig, kind: "fix" | "optimization") {
    const active = document.activeElement;
    const keyboard = kind === "fix" && active instanceof HTMLElement && active.matches(":focus-visible");
    if (session.applyRecommendation(config)) {
      void notices.announce(kind === "fix" ? "Corrección aplicada" : "Optimización aplicada", keyboard);
    } else {
      notices.refuse(kind === "fix" ? "la corrección" : "la optimización");
    }
  }

  function redo() {
    selectElement(null);
    session.redo();
  }
</script>

<svelte:window onkeydown={onKeydown} />

<ShortcutsDialog bind:this={shortcuts} />

<!-- Durante el recorrido, el taller queda inerte: ni clics, ni foco, ni lector de pantalla fuera de la tarjeta. -->
<main class="workshop" class:with-panel={!!panel} inert={tour.touring}>
  <div class="bar-area">
    <WorkshopBar
      mapId={session.draft.mapId}
      {passengerSummary}
      canUndo={session.canUndo}
      canRedo={session.canRedo}
      {report}
      status={session.audit.status}
      invalid={!!session.errorMessage}
      {panel}
      onHome={() => {
        playback.pause();
        onHome();
      }}
      onTemplate={chooseTemplate}
      onScenario={id => {
        closePanel();
        session.loadScenario(id);
      }}
      onPanel={openPanel}
      onUndo={undo}
      onRedo={redo}
    />
  </div>

  <div class="stage-area">
    <Stage
      bind:this={stage}
      {session}
      passengers={session.passengers}
      {report}
      {result}
      ghost={ghost ?? (panel === "optimize" ? optimizerGhost : null)}
      {openIssue}
      {ping}
      onOpenIssue={index => {
        if (index === null) {
          closeIssue();
        } else {
          openIssuePanel(index, "pin");
        }
      }}
      {selectedArea}
      onSelect={select}
      {selectedElement}
      sheetInset={sheetHeight}
      onSelectElement={selectElement}
      help={{ onGuide: () => void openGuide(), onTour: () => tour.start(), onShortcuts: () => shortcuts.open(), onCredits }}
      {viewHeld}
    />
    <WorkshopNotices
      bind:this={notices}
      bind:hiddenErrors
      {session}
      lift={Math.max(0, sheetHeight - telemetryHeight)}
      onUndo={undo}
      onShowPassengers={() => openPanel("passengers")}
      {downloadNotice}
      showDownload={!reportOpen}
      onDismissDownload={() => (downloadNotice = null)}
      hasResult={!!result}
      onOpenGuide={() => void openGuide()}
      onOpenReport={() => void openReport()}
    />
  </div>

  <div class="telemetry-area" bind:offsetHeight={telemetryHeight}>
    <TelemetryDrawer
      {playback}
      result={playback.ready ? result : null}
      status={session.audit.status}
      config={session.config}
      track={session.track}
      bind:open={telemetryOpen}
      bind:chartView
      onDownloadAll={() => void exporter.items.find(item => item.id === "charts")?.run()}
      onDownloadError={(message, retry) => (downloadNotice = { kind: "error", message, retry })}
    />
  </div>

  {#if panel}
    <div class="panel-area">
      {#if panel === "selection" && selectedElement !== null}
        <SidePanel onSheet={height => (sheetHeight = height)} title={elementTitle(selectedElement)} onClose={closePanel}>
          <ElementPanel
            index={selectedElement}
            config={elementConfig}
            insight={elementInsight(selectedElement)}
            onTrack={track => session.setTrack(track)}
            onGesture={gesture}
          />
          <!-- En el teléfono no hay lugar para el menú sobre la pista: sus acciones van acá, en la hoja. -->
          <div class="sheet-actions">
            <ElementActions config={elementConfig} index={selectedElement} onTrack={(track, step) => session.setTrack(track, { step })} onSelect={selectElement} />
          </div>
        </SidePanel>
      {:else if panel === "selection" && selectedArea}
        <SidePanel onSheet={height => (sheetHeight = height)} title={selectionGroup?.title ?? PANEL_TITLES.selection} subtitle={selectionGroup?.points ?? ""} onClose={closePanel}>
          <SelectionPanel
            area={selectedArea}
            draft={session.draft}
            {report}
            errorField={session.errorField}
            errorMessage={session.errorMessage}
            onPatch={patch => session.patch(patch)}
            onGesture={gesture}
          />
          {#if selectedArea === "start"}
            <LiftControls config={elementConfig} onTrack={(track, step) => session.setTrack(track, { step })} onGesture={gesture} />
          {/if}
        </SidePanel>
      {:else if panel === "verdict"}
        <SidePanel onSheet={height => (sheetHeight = height)} title={PANEL_TITLES.verdict} onClose={closePanel}>
          <VerdictPanel
            {result}
            status={session.audit.status}
            onShowIssue={index => openIssuePanel(index, "verdict")}
            onOpenReport={openReport}
            downloads={exporter.items}
            onOptimize={() => openPanel("optimize")}
          />
        </SidePanel>
      {:else if panel === "issue" && openedIssue && result}
        <SidePanel
          bind:this={issueSide}
          onSheet={height => (sheetHeight = height)}
          title={openedIssue.title}
          label={`${PANEL_TITLES.issue}: ${openedIssue.title}`}
          subtitle={`a los ${formatNumber(openedIssue.time, 1)} s`}
          back={issueFrom === "verdict" ? { label: PANEL_TITLES.verdict, onBack: backToVerdict } : undefined}
          onClose={() => closeIssue()}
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
                onApply={(config: SimulationConfig) => applyWithNotice(config, "fix")}
              />
            {/if}
          {:catch error}
            <LoadError message="No se pudieron descargar las correcciones." onRetry={() => issuePanelModule.retry(error)} />
          {/await}
        </SidePanel>
      {:else if panel === "rules"}
        <SidePanel onSheet={height => (sheetHeight = height)} title={PANEL_TITLES.rules} onClose={closePanel}>
          <RulesPanel
            draft={session.draft}
            errorField={session.errorField}
            errorMessage={session.errorMessage}
            onPatch={patch => session.patch(patch)}
            onGesture={gesture}
          />
        </SidePanel>
      {:else if panel === "estimate"}
        <SidePanel onSheet={height => (sheetHeight = height)} title={PANEL_TITLES.estimate} onClose={closePanel}>
          <EstimatePanel {result} seats={session.cartCount * SEATS_PER_CART} />
        </SidePanel>
      {:else if panel === "optimize"}
        <SidePanel onSheet={height => (sheetHeight = height)} title={PANEL_TITLES.optimize} onClose={closePanel}>
          <OptimizePanel
            job={optimizer}
            {result}
            draftKey={designKey(session.preview?.config ?? session.draft)}
            ghost={optimizerGhost}
            onPreview={config => (optimizerGhost = config)}
            onApply={config => {
              optimizerGhost = null;
              applyWithNotice(config, "optimization");
            }}
          />
        </SidePanel>
      {:else if panel === "passengers"}
        <SidePanel onSheet={height => (sheetHeight = height)} title={PANEL_TITLES.passengers} onClose={closePanel}>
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
  {/if}
</main>

<!-- La guía y el informe viajan aparte (ver lib/workshop-parts). -->
{#if tour.touring}
  <Tour onClose={() => void closeTour()} onStep={step => tour.show(step)} />
{/if}

{#if guideModule.promise}
  {#await guideModule.promise then module}
    <module.default bind:this={guideDialog.instance} onPreset={id => session.loadScenario(id)} />
  {/await}
{/if}

{#if result && reportModule.promise}
  {#await reportModule.promise then module}
    <module.default
      bind:this={reportDialog.instance}
      {result}
      {exporter}
      notice={downloadNotice}
      onDismissNotice={() => (downloadNotice = null)}
      onOpenChange={(open: boolean) => (reportOpen = open)}
    />
  {/await}
{/if}

<style>
  .workshop {
    position: fixed;
    inset: 0;
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: auto minmax(0, 1fr) auto;
    grid-template-areas:
      "bar"
      "stage"
      "telemetry";
    background: var(--page-bg);
    color: var(--text);
  }

  .workshop.with-panel {
    grid-template-columns: minmax(0, 1fr) auto;
    grid-template-areas:
      "bar bar"
      "stage panel"
      "telemetry panel";
  }

  .bar-area {
    grid-area: bar;
    min-width: 0;
  }

  .stage-area {
    position: relative;
    grid-area: stage;
    display: grid;
    min-width: 0;
    min-height: 0;
  }

  .telemetry-area {
    grid-area: telemetry;
    min-width: 0;
  }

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

  @media (max-width: 700px) {
    .workshop.with-panel {
      grid-template-columns: minmax(0, 1fr);
      grid-template-areas:
        "bar"
        "stage"
        "telemetry";
    }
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
