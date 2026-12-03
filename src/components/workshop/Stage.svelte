<script lang="ts">
  import { stoppedByViolation } from "../../lib/run-status";
  import { onMount, tick, untrack } from "svelte";
  import HandleLayer from "./HandleLayer.svelte";
  import PlaybackPill from "./PlaybackPill.svelte";
  import ZoomControls from "./ZoomControls.svelte";
  import HelpMenu from "./HelpMenu.svelte";
  import ViewMenu from "./ViewMenu.svelte";
  import { loadViewLayers, saveViewLayers, renderLayerOptions, type ViewLayers } from "../../lib/view-layers";
  import { browserStorage } from "../../lib/browser-storage";
  import IssuePins from "./IssuePins.svelte";
  import TrackProbe from "./TrackProbe.svelte";
  import ElementLayer from "./ElementLayer.svelte";
  import { elementHandles, insertPoint } from "../../lib/track-edit";
  import { probeAt, probeLines } from "../../lib/probe";
  import { pointReading, type PointHandle } from "../../lib/point-readout";
  import { renderSimulation, RENDER_DEFAULT_OPTIONS, MIN_ZOOM, MAX_ZOOM, MIN_VIEW_ZOOM, MAX_VIEW_ZOOM, frameViewAbove, fitBounds } from "../../ui/renderer/index.js";
  import { createCamera, type Camera, type CameraView } from "../../ui/renderer/camera.js";
  import { liftPath } from "../../ui/renderer/lift.js";
  import { trailUntil } from "../../ui/renderer/trail.js";
  import { createFrameLoop, type FrameLoop } from "../../lib/frame-loop";
  import { wheelZoomFactor, zoomAround, pinchPose, type PinchStart, type Viewport } from "../../lib/camera-gestures";
  import { handlesFor } from "../../lib/handles";
  import { nearestTrackPoint, areaAtDistance, areaBounds, elementAtDistance } from "../../lib/track-hit";
  import { focusRanges, elementRanges } from "../../lib/track-focus";
  import { trainScreenPoints } from "../../lib/issue-pins";
  import { needsReframe, previewBounds, refocusesOnSheet, sheetFitAction, REFRAME_MARGIN_PX, type ViewSnapshot } from "../../lib/view-fit";
  import { geometryAt, buildTrack, createInitialState } from "../../physics/index.js";
  import { loadProfile, ribbonRuns } from "../../lib/load-profile";
  import type { AuditResult } from "../../lib/live-audit.svelte";
  import type { SimulationConfig, Track } from "../../lib/types";
  import type { DesignSession } from "../../lib/design-session.svelte";
  import type { AuditReport, AreaId } from "../../lib/audit";
  import type { Passenger } from "../../game/passengers";
  import { designKey } from "../../lib/design-key";
  import { isDrag } from "../../lib/drag-intent";

  interface Props {
    session: DesignSession;
    passengers: Passenger[];
    report: AuditReport | null;
    /** Recorrido auditado: alimenta la franja de fuerza g y las lecturas. */
    result: AuditResult | null;
    /** Corrección que se previsualiza como pista fantasma. */
    ghost?: SimulationConfig | null;
    openIssue: number | null;
    /** Aviso en el pin cuando la reproducción terminó en un incumplimiento. */
    ping: boolean;
    onOpenIssue: (index: number | null) => void;
    selectedArea: AreaId | null;
    onSelect: (area: AreaId | null) => void;
    /** Punto elegido del trazado personalizado. */
    selectedElement: number | null;
    /** Alto de la hoja del panel en el teléfono (0 si el panel va al costado). */
    sheetInset?: number;
    onSelectElement: (index: number | null) => void;
    /** Opciones del botón (?): la ayuda vive en el lienzo, en todos los anchos. */
    help: { onGuide: () => void; onTour: () => void; onShortcuts: () => void; onCredits: () => void };
    /** El recorrido guiado muestra la Vista abierta. */
    viewHeld?: boolean;
  }

  let {
    session,
    passengers,
    report,
    result,
    ghost = null,
    openIssue,
    ping,
    onOpenIssue,
    selectedArea,
    onSelect,
    selectedElement,
    sheetInset = 0,
    onSelectElement,
    help,
    viewHeld = false
  }: Props = $props();


  /** Radio de captura de la vía para seleccionar con un clic (px). */
  const HIT_RADIUS_PX = 14;
  const BUTTON_ZOOM_STEP = 1.4;
  const FOLLOW_ZOOM = 1.6;
  const CAMERA_ANIMATION_MS = 320;
  const FIT_VIEW: CameraView = { mode: "fit", zoom: 1 };
  /**
   * En el personalizado el clic sobre la vía espera este tiempo antes de
   * seleccionar: si llega un doble clic (agregar punto), la selección no
   * abre el panel ni mueve la cámara bajo el segundo clic.
   */
  const DOUBLE_CLICK_MS = 260;

  type Pose = { zoom: number; centerX: number; centerY: number };

  let canvas: HTMLCanvasElement;
  let loop: FrameLoop | undefined;

  let view = $state.raw<CameraView>(FIT_VIEW);
  let camera = $state.raw<Camera | null>(null);
  let dragging = $state(false);
  let animating = $state(false);
  let hoverTrack = $state(false);
  /** Punto de la vía bajo el cursor, para la lectura de v, g y N. */
  let hover = $state.raw<{ x: number; y: number; distance: number } | null>(null);
  let panning = $state(false);
  /** Motivo por el que no se pudo agregar un punto con doble clic. */
  let pointMessage = $state("");
  let pendingSelect: ReturnType<typeof setTimeout> | null = null;
  /** Gesto de rueda en curso: la escala cambia en cada evento y no se cachea una capa por evento. */
  let wheeling = $state(false);
  let wheelTimer: ReturnType<typeof setTimeout> | null = null;
  /** Tras el último evento de rueda, cuánto se espera para dar el gesto por terminado (ms). */
  const WHEEL_SETTLE_MS = 200;

  /** El destino se recalcula en cada cuadro: si la pista cambia en el medio (otro recorrido), se llega a su encuadre sin saltar. */
  let animation: { from: Pose; target: CameraView; start: number } | null = null;
  /** Punteros activos sobre el lienzo, para el zoom con dos dedos. */
  const pointers = new Map<number, { x: number; y: number }>();
  let pinch: PinchStart | null = null;
  let press: { x: number; y: number; centerX: number; centerY: number; scale: number; fitScale: number; moved: boolean } | null = null;
  let viewBeforeDrag: CameraView = FIT_VIEW;
  /** El encuadre conservado antes del gesto: un clic en una manija (sin moverla) lo deja como estaba. */
  let keptBeforeDrag = false;
  /** El encuadre actual viene de enfocar una selección: al deseleccionar se vuelve al ajuste. */
  let zoomedForSelection = false;
  /**
   * La vista quedó conservada al soltar una manija desde el encuadre completo:
   * si después el lienzo cambia de tamaño (se abre un panel) y el trazado ya
   * no entra, se vuelve a encuadrar. Cualquier otro cambio de vista lo apaga.
   */
  let keptFromFit = false;

  let playback = $derived(session.playback);
  let live = $derived(!playback.playing && session.preview ? session.preview : { config: session.config, track: session.track });

  // Un aviso de «no se puede agregar» vale hasta que el trazado cambia.
  $effect(() => {
    void live.config.track;
    untrack(() => (pointMessage = ""));
  });

  // Con otra pista (deshacer con el teclado, plantilla), la lectura vieja quedaría flotando fuera de la vía.
  $effect(() => {
    void live.track;
    untrack(() => (hover = null));
  });
  let handles = $derived(handlesFor(live.track, live.config));
  let trackHandles = $derived(elementHandles(live.track, live.config));
  /** Letras que ya lleva una manija de elemento (B, C, D, E…): no se repiten como insignia. */
  let handleLetters = $derived(new Set(trackHandles.map(handle => handle.letter).filter(Boolean)));
  let focus = $derived(selectedElement !== null ? elementRanges(live.track, selectedElement) : focusRanges(live.track, selectedArea));
  // Las letras van en las manijas; durante la reproducción las manijas se ocultan y quedan solo las letras.
  let markers = $derived(
    live.track.markers
      .filter(marker => playback.playing || !handleLetters.has(marker.label))
      .map(marker => {
        const point = geometryAt(live.track, marker.distance);
        return { label: marker.label, x: point.x, y: point.y };
      })
  );
  let issues = $derived(report?.issues ?? []);

  /** Capas del dibujo elegidas en «Vista» (se recuerdan en el navegador). */
  let layers = $state.raw<ViewLayers>(loadViewLayers(browserStorage()));

  function changeLayers(next: ViewLayers) {
    layers = next;
    saveViewLayers(browserStorage(), next);
  }
  /** El dictamen corresponde al diseño que se ve (no a uno anterior mientras se edita). */
  let auditCurrent = $derived(!!result && result.key === designKey(live.config));
  let profile = $derived(result ? loadProfile(result.history, buildTrack(result.config)) : []);
  /** El tren en el cabezal si el recorrido auditado es el que se ve; si no, parado en A. */
  let trainState = $derived((auditCurrent ? playback.viewState : null) ?? createInitialState(live.config));
  /** El tren en pantalla (cabeza a cola): un pin de incumplimiento que lo tapa sube. */
  let trainPoints = $derived(camera ? trainScreenPoints(live.track, trainState.distance, live.config, point => ({ x: camera!.toX(point.x), y: camera!.toY(point.y) })) : []);
  /** La estela del recorrido auditado hasta el cabezal. */
  let trail = $derived(auditCurrent && result ? trailUntil(result.history, playback.time) : []);
  let ribbon = $derived(layers.ribbon && auditCurrent && result ? ribbonRuns(profile, live.track, live.config) : []);
  let probe = $derived.by(() => {
    if (!hover || !result || !auditCurrent || playback.playing || dragging || panning) return null;

    const readout = probeAt(result.history, live.track, hover.distance);
    const stopped = stoppedByViolation(result.final.status) && hover.distance > result.final.distance;
    return { ...hover, section: readout?.section ?? "", lines: probeLines(readout, { stoppedByViolation: stopped }) };
  });

  /**
   * Lectura de v, g y N sobre las manijas: solo con un dictamen vigente del
   * diseño que se ve, y no mientras se reproduce, se arrastra o se panea.
   */
  let reading = $derived.by(() => {
    if (!result || !auditCurrent || playback.playing || dragging || panning) return null;
    const run = result;
    const track = live.track;
    return (handle: PointHandle) => pointReading(run, track, handle);
  });

  let ghostTrack = $derived.by((): Track | undefined => {
    if (!ghost) return undefined;
    try {
      return buildTrack(ghost);
    } catch {
      return undefined;
    }
  });
  // Las letras A–F son elementos DOM (manijas o insignias), no se dibujan en el canvas.
  let options = $derived({ ...RENDER_DEFAULT_OPTIONS, ...renderLayerOptions(layers), showReadings: false, showMarkers: false });
  let reducedMotion = typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  $effect(() => {
    void [live, trainState, trail, passengers, issues, focus, view, ribbon, ghostTrack, options];
    loop?.invalidate();
  });

  $effect(() => {
    // Se lee antes de usar `loop`: con `loop?.` el argumento no se evaluaría y el efecto
    // quedaría sin dependencias mientras el bucle aún no existe.
    const active = playback.playing || animating || dragging;
    loop?.setActive(active);
  });

  onMount(() => {
    loop = createFrameLoop(draw);
    loop.setActive(playback.playing || animating || dragging);
    loop.invalidate();

    const resize = new ResizeObserver(() => loop?.invalidate());
    resize.observe(canvas);
    canvas.addEventListener("wheel", onWheel, { passive: false });

    return () => {
      if (pendingSelect) clearTimeout(pendingSelect);
      if (wheelTimer) clearTimeout(wheelTimer);
      resize.disconnect();
      canvas.removeEventListener("wheel", onWheel);
      loop?.destroy();
    };
  });

  function draw(elapsed: number) {
    playback.tick(elapsed);
    if (animation) stepAnimation(performance.now());

    const used = renderSimulation(canvas, {
      state: trainState,
      config: live.config,
      track: live.track,
      passengers,
      history: trail,
      camera: view,
      // Mientras la escala cambia en cada cuadro (animación o pellizco), no se cachea una capa por cuadro.
      options: animating || pinch || wheeling ? { ...options, cacheWorld: false } : options,
      issues,
      focus,
      ribbon,
      ghostTrack
    });

    if (used && projectionChanged(used, camera)) camera = used;
  }

  function projectionChanged(next: Camera, previous: Camera | null): boolean {
    if (!previous) return true;
    return (
      next.width !== previous.width ||
      next.height !== previous.height ||
      Math.abs(next.scale - previous.scale) > 1e-6 ||
      Math.abs(next.toX(0) - previous.toX(0)) > 0.05 ||
      Math.abs(next.toY(0) - previous.toY(0)) > 0.05
    );
  }

  /** Pose (zoom y centro en metros) que muestra hoy la cámara. */
  function poseOf(source: Camera): Pose {
    return { zoom: source.scale / source.fitScale, centerX: source.fromX(source.width / 2), centerY: source.fromY(source.height / 2) };
  }

  /** Pose de una vista pedida, resolviendo los centros por defecto. */
  function poseFor(target: CameraView): Pose {
    const probe = createCamera(camera?.width ?? canvas.clientWidth, camera?.height ?? canvas.clientHeight, {
      state: trainState,
      track: live.track,
      camera: target
    });
    return poseOf(probe);
  }

  function clampToTrack(next: CameraView): CameraView {
    if (next.mode !== "fit" || next.centerX === undefined || next.centerY === undefined) return next;

    const bounds = fitBounds(live.track, liftPath(live.track));
    return {
      ...next,
      centerX: Math.min(bounds.maxX, Math.max(bounds.minX, next.centerX)),
      centerY: Math.min(bounds.maxY, Math.max(bounds.minY, next.centerY))
    };
  }

  function cancelAnimation() {
    animation = null;
    animating = false;
  }

  function viewportOf(source: Camera): Viewport {
    return { width: source.width, height: source.height, fitScale: source.fitScale };
  }

  function animateTo(target: CameraView) {
    keptFromFit = false;
    if (!camera || reducedMotion) {
      view = target;
      return;
    }

    animation = { from: poseOf(camera), target, start: performance.now() };
    animating = true;
  }

  function stepAnimation(now: number) {
    if (!animation) return;

    const progress = Math.min(1, (now - animation.start) / CAMERA_ANIMATION_MS);
    const eased = 1 - (1 - progress) ** 3;
    const { from } = animation;
    const to = poseFor(animation.target);

    if (progress >= 1) {
      view = animation.target;
      animation = null;
      animating = false;
      return;
    }

    view = {
      mode: "fit",
      zoom: from.zoom * (to.zoom / from.zoom) ** eased,
      centerX: from.centerX + (to.centerX - from.centerX) * eased,
      centerY: from.centerY + (to.centerY - from.centerY) * eased
    };
  }

  /** Encuadra un área del diseño (zoom a la selección). */
  function focusArea(area: AreaId) {
    const bounds = areaBounds(live.track, area);
    if (!bounds || !camera) return;

    zoomedForSelection = true;
    animateTo(frameViewAbove(camera.width, camera.height, coveredBottom(), live.track, bounds));
  }

  /** Cuánto tapa la hoja del panel (teléfono) la parte de abajo del lienzo (px). */
  function coveredBottom(): number {
    if (!sheetInset || !canvas) return 0;

    const rect = canvas.getBoundingClientRect();
    return Math.max(0, Math.min(rect.height, sheetInset - (window.innerHeight - rect.bottom)));
  }

  /** Lo que tapa la hoja (px): los controles de abajo (reproducción, zoom, ayuda) suben por encima. */
  let sheetCover = $state(0);
  $effect(() => {
    void sheetInset;
    sheetCover = untrack(coveredBottom);
  });

  /** La vista completa encuadrada por encima de la hoja; si la vista ya no es esta (se movió), la hoja no la toca. */
  let sheetFrame: CameraView | null = null;

  // Sin selección ni problema enfocados (Dictamen, Estimación, Pasajeros…), la vista completa se
  // encuadra en lo que deja la hoja del teléfono, y vuelve a la vista completa al cerrarla.
  $effect(() => {
    void sheetInset;
    untrack(() => {
      if (!camera) return;
      const current = animation?.target ?? view;
      const covered = coveredBottom();
      const action = sheetFitAction({
        covered,
        wholeView: current.mode === "fit" && current.centerX === undefined,
        framedForSheet: sheetFrame !== null && current === sheetFrame,
        focused: zoomedForSelection || selectedArea !== null || openIssue !== null || ghostTrack !== undefined,
        dragging
      });
      if (action === "frame") {
        sheetFrame = frameViewAbove(camera.width, camera.height, covered, live.track, fitBounds(live.track, liftPath(live.track)));
        animateTo(sheetFrame);
      } else if (action === "restore") {
        sheetFrame = null;
        animateTo(FIT_VIEW);
      }
    });
  });

  // La hoja aparece (o cambia de alto) después de elegir: se vuelve a encuadrar por encima de ella.
  $effect(() => {
    void sheetInset;
    untrack(() => {
      if (selectedArea && refocusesOnSheet({ zoomedForSelection, hasSelection: true, dragging })) focusArea(selectedArea);
    });
  });

  // El problema abierto o una vista previa (con la hoja del teléfono, si tapa) que no se ven enteros
  // se encuadran en la parte visible. Si ya se ven, la cámara no se mueve; al quitarlos, no vuelve atrás.
  $effect(() => {
    const ghostShown = ghostTrack ?? null;
    const area = openIssue !== null && auditCurrent ? (issues[openIssue]?.area ?? null) : null;
    void sheetInset;
    untrack(() => {
      if (!camera || dragging || playback.playing) return;
      const bounds = previewBounds(live.track, ghostShown, area);
      const covered = coveredBottom();
      if (bounds && needsReframe(bounds, camera, REFRAME_MARGIN_PX, covered)) {
        animateTo(frameViewAbove(camera.width, camera.height, covered, live.track, bounds));
      }
    });
  });

  /** Tamaño del lienzo en el último cuadro (px), para saber cuándo cambió. */
  let lastSize = { width: 0, height: 0 };

  $effect(() => {
    const current = camera;
    if (!current) return;
    void current.width;
    void current.height;
    untrack(() => {
      const previous = lastSize;
      lastSize = { width: current.width, height: current.height };
      const resized = previous.width > 0 && (previous.width !== current.width || previous.height !== current.height);

      // En pleno arrastre (p. ej. se abre un panel y el lienzo se angosta), la esquina superior izquierda
      // queda fija: la pista no se corre bajo el cursor.
      if (resized && dragging && view.mode === "fit" && view.centerX !== undefined && view.centerY !== undefined) {
        view = {
          ...view,
          centerX: view.centerX - (previous.width - current.width) / (2 * current.scale),
          centerY: view.centerY + (previous.height - current.height) / (2 * current.scale)
        };
        return;
      }

      // Con la vista conservada, si el lienzo cambia de tamaño y el trazado ya no entra, se encuadra.
      if (!keptFromFit || dragging) return;
      if (needsReframe(fitBounds(live.track, liftPath(live.track)), current)) animateTo(FIT_VIEW);
    });
  });

  /** Margen (px) que el elemento elegido guarda con la hoja del panel (teléfono). */
  const REVEAL_MARGIN_PX = 48;

  /**
   * Si la hoja del panel (teléfono) o un borde tapa el elemento elegido, corre
   * la vista sin cambiar el zoom hasta dejarlo en la parte visible. Si ya se
   * ve, la cámara no se mueve.
   */
  function revealElement(x: number, y: number) {
    // Un reencuadre en curso (p. ej. al soltar una manija fuera de la vista) ya lo va a mostrar todo.
    if (!camera || dragging || animation) return;

    const covered = coveredBottom();
    const visible = camera.height - covered;
    const screenX = camera.toX(x);
    const screenY = camera.toY(y);
    // Contra la hoja del panel se deja margen; contra los bordes, solo si quedó fuera del lienzo.
    const hiddenY = screenY > visible - (covered > 0 ? REVEAL_MARGIN_PX : 0) || screenY < 0;
    const hiddenX = screenX > camera.width || screenX < 0;
    if (!hiddenX && !hiddenY) return;

    const pose = poseOf(camera);
    animateTo({
      mode: "fit",
      zoom: pose.zoom,
      centerX: hiddenX ? pose.centerX + (screenX - camera.width / 2) / camera.scale : pose.centerX,
      centerY: hiddenY ? pose.centerY - (screenY - visible / 2) / camera.scale : pose.centerY
    });
  }

  // El elemento elegido (o la hoja que aparece después) no queda tapado.
  $effect(() => {
    const index = selectedElement;
    void sheetInset;
    untrack(() => {
      if (index === null) return;
      const anchor = trackHandles.find(handle => handle.index === index && (handle.kind === "point" || handle.kind === "hillCrest" || handle.kind === "end"));
      if (anchor) revealElement(anchor.x, anchor.y);
    });
  });

  /** Vuelve al encuadre completo si el zoom actual vino de una selección. */
  export function leaveFocus() {
    if (!zoomedForSelection) return;
    zoomedForSelection = false;
    keptFromFit = false;
    animateTo(FIT_VIEW);
  }

  function fit() {
    zoomedForSelection = false;
    keptFromFit = false;
    animateTo(FIT_VIEW);
  }

  /** Encuadre completo (el recorrido guiado empieza así). */
  export function fitView() {
    fit();
  }

  /** La vista de la cámara, para volver a ella (el recorrido guiado la guarda al empezar). */
  export function viewSnapshot(): ViewSnapshot {
    return { view: animation?.target ?? view, zoomedForSelection };
  }

  /**
   * Vuelve a una vista guardada, sin animación. Espera a que se apliquen los
   * cambios pendientes (una selección restaurada se enfoca sola) y los pisa.
   */
  export async function restoreView(snapshot: ViewSnapshot) {
    await tick();
    cancelAnimation();
    keptFromFit = false;
    zoomedForSelection = snapshot.zoomedForSelection;
    view = snapshot.view;
  }

  /** Zoom anclado al píxel (px, py), calculado desde la vista pedida y no desde el último cuadro. */
  function zoomAt(factor: number, px: number, py: number) {
    if (!camera || dragging) return;

    zoomedForSelection = false;
    keptFromFit = false;
    cancelAnimation();

    if (view.mode === "follow") {
      view = { mode: "follow", zoom: Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, view.zoom * factor)) };
      return;
    }

    const pose = zoomAround(poseFor(view), factor, px, py, viewportOf(camera));
    view = pose.zoom <= MIN_VIEW_ZOOM + 1e-6 ? FIT_VIEW : clampToTrack({ mode: "fit", ...pose });
  }

  function localPoint(event: PointerEvent | WheelEvent) {
    const rect = canvas.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  }

  function onWheel(event: WheelEvent) {
    if (!event.deltaY) return;
    event.preventDefault();
    wheeling = true;
    if (wheelTimer) clearTimeout(wheelTimer);
    wheelTimer = setTimeout(() => {
      wheeling = false;
      loop?.invalidate();
    }, WHEEL_SETTLE_MS);
    const point = localPoint(event);
    zoomAt(wheelZoomFactor(event.deltaY, event.deltaMode, canvas.clientHeight), point.x, point.y);
  }

  function trackHit(px: number, py: number) {
    if (!camera) return null;
    const hit = nearestTrackPoint(live.track, camera.fromX(px), camera.fromY(py));
    return hit.gap * camera.scale <= HIT_RADIUS_PX ? hit : null;
  }

  function pinchSpan() {
    const [a, b] = [...pointers.values()];
    return { distance: Math.hypot(a.x - b.x, a.y - b.y), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  }

  function onPointerDown(event: PointerEvent) {
    if (!camera || event.button !== 0) return;

    const point = localPoint(event);
    pointers.set(event.pointerId, point);
    canvas.setPointerCapture(event.pointerId);
    cancelAnimation();

    if (pointers.size === 2) {
      // Dos dedos: zoom con pellizco en lugar de paneo.
      const span = pinchSpan();
      press = null;
      panning = false;
      zoomedForSelection = false;
      keptFromFit = false;
      pinch = { pose: poseFor(view), distance: Math.max(1, span.distance), x: span.x, y: span.y };
      return;
    }

    press = {
      x: point.x,
      y: point.y,
      centerX: camera.fromX(camera.width / 2),
      centerY: camera.fromY(camera.height / 2),
      scale: camera.scale,
      fitScale: camera.fitScale,
      moved: false
    };
  }

  function onPointerMove(event: PointerEvent) {
    const point = localPoint(event);

    if (pointers.has(event.pointerId)) pointers.set(event.pointerId, point);

    if (pinch && pointers.size === 2 && camera) {
      const span = pinchSpan();
      const pose = pinchPose(pinch, span.distance, span.x, span.y, viewportOf(camera));
      view = clampToTrack({ mode: "fit", ...pose });
      return;
    }

    if (!press) {
      const hit = trackHit(point.x, point.y);
      hoverTrack = !!hit;
      hover = hit ? { x: hit.x, y: hit.y, distance: hit.distance } : null;
      return;
    }

    hover = null;

    const dx = point.x - press.x;
    const dy = point.y - press.y;

    if (!press.moved && !isDrag(press, point)) return;

    press.moved = true;
    panning = true;
    zoomedForSelection = false;
    keptFromFit = false;
    view = clampToTrack({
      mode: "fit",
      zoom: Math.min(MAX_VIEW_ZOOM, Math.max(MIN_VIEW_ZOOM, press.scale / press.fitScale)),
      centerX: press.centerX - dx / press.scale,
      centerY: press.centerY + dy / press.scale
    });
  }

  function releasePointer(event: PointerEvent) {
    pointers.delete(event.pointerId);
    if (pointers.size < 2) pinch = null;
  }

  function onPointerUp(event: PointerEvent) {
    releasePointer(event);
    const current = press;
    press = null;
    panning = false;

    if (!current || current.moved) return;

    const point = localPoint(event);
    const hit = trackHit(point.x, point.y);

    if (hit) {
      // Un tramo de un elemento (punto, loop, colina, recta final) elige el elemento; la caída y el frenado, su área.
      const element = elementAtDistance(live.track, hit.distance);
      const area = areaAtDistance(live.track, hit.distance);
      const choose = () => {
        pendingSelect = null;
        if (element !== null) {
          onSelectElement(element);
          return;
        }
        onSelect(area);
        focusArea(area);
      };

      // Se espera por si es un doble clic (agrega un punto).
      if (pendingSelect) clearTimeout(pendingSelect);
      pendingSelect = setTimeout(choose, DOUBLE_CLICK_MS);
    } else if (selectedArea) {
      onSelect(null);
      leaveFocus();
    } else if (selectedElement !== null) {
      // Clic en el cielo: suelta el punto elegido.
      onSelectElement(null);
    }
  }

  function onDragState(active: boolean, moved = true) {
    if (!camera) return;

    if (active) {
      // Si la cámara venía animándose, al soltar se vuelve a su destino y no a la pose intermedia.
      viewBeforeDrag = animation ? animation.target : view;
      keptBeforeDrag = keptFromFit;
      keptFromFit = false;
      cancelAnimation();
      session.beginGesture();
      const pose = poseOf(camera);
      view = { mode: "fit", zoom: pose.zoom, centerX: pose.centerX, centerY: pose.centerY, scale: camera.scale };
      dragging = true;
      return;
    }

    dragging = false;
    session.endGesture();
    const before = viewBeforeDrag;

    // Un clic en una manija no movió nada: la vista queda como antes de apretar.
    if (!moved) {
      view = before;
      keptFromFit = keptBeforeDrag;
      return;
    }

    if (before.mode === "follow") {
      animateTo(before);
      return;
    }

    // Desde el encuadre completo, solo se vuelve a encuadrar si el trazado nuevo ya no entra en la vista.
    if (before.centerX === undefined && needsReframe(fitBounds(live.track, liftPath(live.track)), camera)) {
      animateTo(before);
      return;
    }

    // Se queda donde está, con la escala expresada como zoom del nuevo encuadre.
    const fitScale = createCamera(camera.width, camera.height, { state: trainState, track: live.track, camera: FIT_VIEW }).fitScale;
    const zoom = camera.scale / fitScale;
    const kept: CameraView = {
      mode: "fit",
      zoom: Math.min(MAX_VIEW_ZOOM, Math.max(MIN_VIEW_ZOOM, zoom)),
      centerX: camera.fromX(camera.width / 2),
      centerY: camera.fromY(camera.height / 2)
    };
    // Con un trazado más chico, la escala actual queda por debajo del encuadre completo (zoom < 1):
    // se conserva exacta, como durante el arrastre, hasta que se use el zoom o «Encuadrar».
    view = clampToTrack(zoom < MIN_VIEW_ZOOM ? { ...kept, scale: camera.scale } : kept);
    keptFromFit = before.centerX === undefined;
  }

  /** Doble clic: sobre la vía agrega un punto; fuera de la vía encuadra. */
  function onDoubleClick(event: MouseEvent) {
    if (pendingSelect) clearTimeout(pendingSelect);
    pendingSelect = null;

    const hit = camera ? trackHit(event.clientX - canvas.getBoundingClientRect().left, event.clientY - canvas.getBoundingClientRect().top) : null;

    if (!hit) {
      fit();
      return;
    }

    const result = insertPoint(live.config, hit.x, hit.y);
    if ("error" in result) {
      pointMessage = result.error;
      return;
    }

    pointMessage = "";
    session.setTrack(result.track, { step: true });
    onSelectElement(result.index);
  }

  function toggleFollow() {
    zoomedForSelection = false;
    keptFromFit = false;
    view = view.mode === "follow" ? FIT_VIEW : { mode: "follow", zoom: FOLLOW_ZOOM };
  }

  function zoomButton(factor: number) {
    if (!camera) return;
    zoomAt(factor, camera.width / 2, camera.height / 2);
  }
</script>

<div class="stage" data-tour="track" data-ghost={ghost ? "true" : undefined}>
  <canvas
    bind:this={canvas}
    class:pointer={hoverTrack && !panning}
    class:grabbing={panning}
    aria-label="Pista y tren. Hacé clic en la vía para elegir una parte; arrastrá el fondo para moverte; usá la rueda para acercar."
    onpointerdown={onPointerDown}
    onpointermove={onPointerMove}
    onpointerup={onPointerUp}
    onpointerleave={() => {
      hover = null;
      hoverTrack = false;
    }}
    onpointercancel={event => {
      releasePointer(event);
      press = null;
      panning = false;
    }}
    ondblclick={onDoubleClick}
  ></canvas>

  {#if camera}
    <HandleLayer
      {camera}
      {handles}
      {markers}
      {selectedArea}
      hidden={playback.playing}
      config={live.config}
      {onDragState}
      onPatch={patch => session.patch(patch, { discardInvalid: true })}
      onSelect={area => onSelect(area)}
      {reading}
      bottomCover={sheetInset ? coveredBottom() : 0}
    />

    <ElementLayer
      {camera}
      handles={trackHandles}
      config={live.config}
      selected={selectedElement}
      hidden={playback.playing}
      {onDragState}
      onTrack={(track, step) => session.setTrack(track, { step })}
      onSelect={onSelectElement}
      bottomCover={sheetInset ? coveredBottom() : 0}
      {reading}
      fixedHandles={handles}
    />
  {/if}

  {#if camera}
    <div class="pins">
      <IssuePins {camera} issues={auditCurrent ? issues : []} hidden={playback.playing || dragging} {openIssue} {ping} onOpen={onOpenIssue} train={trainPoints} />
    </div>
  {/if}

  {#if probe && camera}
    <div class="pins">
      <TrackProbe {camera} x={probe.x} y={probe.y} section={probe.section} lines={probe.lines} />
    </div>
  {/if}

  <div class="overlay top-left">
    <!-- Los avisos responden a lo que se acaba de hacer; la ayuda general está en el recorrido guiado. -->
    {#if pointMessage}
      <p class="hint warn" role="status">{pointMessage}</p>
    {/if}
  </div>

  <div class="overlay top-right">
    <ViewMenu {layers} onChange={changeLayers} config={live.config} track={live.track} current={auditCurrent} held={viewHeld} />
  </div>

  <div class="overlay bottom-left" data-tour="playback" style:translate={sheetCover ? `0 ${-sheetCover}px` : undefined}>
    <PlaybackPill {playback} auditStatus={session.audit.status} />
  </div>

  <div class="overlay bottom-right" style:translate={sheetCover ? `0 ${-sheetCover}px` : undefined}>
    <ZoomControls
      following={view.mode === "follow"}
      onZoomIn={() => zoomButton(BUTTON_ZOOM_STEP)}
      onZoomOut={() => zoomButton(1 / BUTTON_ZOOM_STEP)}
      onFit={fit}
      onFollow={toggleFollow}
    />
    <HelpMenu {...help} />
  </div>
</div>

<style>
  .stage {
    position: relative;
    min-width: 0;
    min-height: 0;
    overflow: hidden;
    background: var(--surface-muted);
  }

  canvas {
    display: block;
    width: 100%;
    height: 100%;
    cursor: grab;
    touch-action: none;
  }

  canvas.pointer {
    cursor: pointer;
  }

  canvas.grabbing {
    cursor: grabbing;
  }

  .pins {
    position: absolute;
    inset: 0;
    overflow: hidden;
    pointer-events: none;
  }

  .overlay {
    position: absolute;
    display: flex;
    gap: 8px;
    pointer-events: none;
  }

  .overlay > :global(*) {
    pointer-events: auto;
  }

  .top-left {
    top: 12px;
    left: 12px;
  }

  .top-right {
    top: 12px;
    right: 12px;
  }

  .bottom-left {
    left: 12px;
    bottom: 12px;
  }

  .bottom-right {
    right: 12px;
    bottom: 12px;
    gap: var(--space-2);
  }

  .hint {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    margin: 0;
    padding: 7px 8px 7px 12px;
    border-radius: 999px;
    background: var(--overlay-surface);
    box-shadow: var(--shadow-sm);
    color: var(--text-soft);
    font-size: 12px;
    font-weight: 700;
    backdrop-filter: blur(6px);
  }

  .hint.warn {
    background: var(--accent-soft);
    color: var(--warn-text);
  }


  /* En el teléfono, la barra de reproducción sube sobre la hoja. */
  @media (max-width: 700px) {
    .bottom-left {
      right: 12px;
      bottom: 60px;
    }
  }
</style>
