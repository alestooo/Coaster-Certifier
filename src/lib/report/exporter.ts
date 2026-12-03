/**
 * Las descargas del dictamen y del informe, en una sola lista: informe en
 * PDF y como página web, imprimir, datos (CSV), dictamen (JSON), gráficas
 * y todo junto. Siempre del último diseño auditado, con su nombre.
 */
import { buildTrack, runSimulation, toCsv } from "../../physics/index.js";
import { chartSpecs, specFileId, specTitle, DEFAULT_CHART_VIEW, type ChartSpec, type ChartView } from "../../ui/charts/chart-spec.js";
import { LazyModule } from "../lazy-module.svelte";
import { whenIdle as browserIdle } from "../idle";
import { downloadBlob, downloadJson, downloadText, printDocument } from "../../ui/export";
import { designName } from "../report-text";
import type { AuditResult } from "../live-audit.svelte";
import type { Passenger } from "../../game/passengers";
import { buildReport } from "./model";
import { reportHtml } from "./html";
import { preloadPdf, reportPdfBlob } from "./pdf";
import { dataUrlBytes, zipFiles, type BundleFile } from "./bundle";
import { chartFileName, reportFileName } from "./files";
import type { FigureKind, ReportDocument, ReportImages } from "./types";

export type DownloadId = "pdf" | "html" | "print" | "csv" | "json" | "charts" | "all";

export const DOWNLOAD_LABELS: Readonly<Record<DownloadId, string>> = Object.freeze({
  pdf: "Informe (PDF)",
  html: "Informe como página web (HTML)",
  print: "Imprimir…",
  csv: "Datos de cada instante (CSV)",
  json: "Dictamen (JSON)",
  charts: "Gráficas (PNG, ZIP)",
  all: "Todo (ZIP)"
});

export interface DownloadItem {
  id: DownloadId;
  label: string;
  /**
   * Prepara y descarga; los errores van a `onError`, nunca se lanzan. Con
   * `issuedAt`, el documento lleva esa emisión (la de la hoja abierta).
   * Si la misma descarga ya se está preparando, no se repite.
   */
  run: (issuedAt?: Date) => Promise<void>;
}

export interface ExporterDeps {
  result: () => AuditResult | null;
  /** Los pasajeros con que se auditó ese resultado (no los que se están editando). */
  passengers: (result: AuditResult) => readonly Passenger[];
  now?: () => Date;
  /** Aviso para la persona, con la acción para reintentar. */
  onError: (message: string, retry: () => void) => void;
  /** Qué se está preparando (el PDF y los ZIP tardan unos segundos); null cuando ya no queda ninguna. */
  onProgress?: (label: string | null) => void;
  /** Qué se terminó de descargar («Informe descargado (PDF)»); imprimir no avisa (el diálogo ya se ve). */
  onDone?: (message: string) => void;
  /** Cómo esperar a que el navegador esté ocioso (la precarga no debe trabar la interfaz). */
  whenIdle?: (task: () => void) => void;
  /** Lo que muestra el panel de gráficas: las imágenes de los ZIP son esas (por defecto, las de al abrir). */
  chartView?: () => ChartView;
}

export interface ChartImageJob {
  name: string;
  spec: ChartSpec;
  title: string;
}

export interface ReportExporter {
  items: DownloadItem[];
  /** El informe del resultado, emitido en `issuedAt`. */
  document: (result: AuditResult, issuedAt: Date) => ReportDocument;
  /** Las tres figuras del informe a 1600 × 900 (se dibujan una vez por resultado). */
  reportImages: (result: AuditResult) => Promise<ReportImages>;
  /** Descarga el motor del PDF en segundo plano, cuando el navegador está ocioso. */
  preload: () => void;
}

const NO_RESULT = "Todavía no hay un dictamen para descargar.";
const RETRY_ZIP = "No se pudo armar el ZIP. Revisá la conexión y volvé a intentar.";

const FAILURES: Readonly<Record<DownloadId, string>> = Object.freeze({
  pdf: "No se pudo generar el PDF. Revisá la conexión y volvé a intentar.",
  html: "No se pudo preparar la página del informe.",
  print: "No se pudo preparar el informe para imprimir.",
  csv: "No se pudieron preparar los datos.",
  json: "No se pudo preparar el dictamen.",
  charts: RETRY_ZIP,
  all: RETRY_ZIP
});

const PROGRESS: Readonly<Record<DownloadId, string>> = Object.freeze({
  pdf: "Generando el PDF del informe…",
  html: "Preparando la página del informe…",
  print: "Preparando el informe para imprimir…",
  csv: "Preparando los datos…",
  json: "Preparando el dictamen…",
  charts: "Dibujando las gráficas…",
  all: "Armando el ZIP con todo…"
});

/** Lo que se avisa al terminar bien; imprimir abre su propio diálogo y no avisa. */
const DONE: Readonly<Partial<Record<DownloadId, string>>> = Object.freeze({
  pdf: "Informe descargado (PDF)",
  html: "Informe descargado (HTML)",
  csv: "Datos descargados (CSV)",
  json: "Dictamen descargado (JSON)",
  charts: "Gráficas descargadas (ZIP)",
  all: "Todo descargado (ZIP)"
});

const FIGURES: readonly FigureKind[] = ["load", "speed", "energy"];

/** Espera máxima de la precarga si el navegador no avisa cuándo está ocioso (Safari), en ms. */
const PRELOAD_FALLBACK_MS = 1500;

/** Chart.js viaja con las gráficas, no con el taller: se descarga al dibujar la primera imagen. */
const chartImages = new LazyModule(() => import("../../ui/charts/image.js"));

/** Datos de cada instante: el mismo CSV que el script headless (historial completo). */
export function reportCsv(result: AuditResult): string {
  return toCsv(runSimulation(result.config).history);
}

/** Dictamen en JSON: diseño, configuración, dictamen y la vía (tramos y marcas). */
export function reportJson(result: AuditResult, date: Date) {
  const track = buildTrack(result.config);
  return {
    generatedAt: date.toISOString(),
    map: designName(result.config),
    config: result.config,
    verdict: result.verdict,
    track: { sections: track.sections, markers: track.markers }
  };
}

/** Las ocho imágenes del panel, con el eje y las magnitudes que se ven, y el nombre de cada archivo. */
export function chartImageJobs(view: ChartView, design: string, date: Date, folder = ""): ChartImageJob[] {
  return chartSpecs(view).map(spec => ({ name: `${folder}${chartFileName(specFileId(spec), design, date)}`, spec, title: specTitle(spec) }));
}

function chartOptions(result: AuditResult) {
  return { xAxis: "time" as const, config: result.config, track: buildTrack(result.config), events: result.verdict.violations, markers: true, sections: true };
}

const blobBytes = (blob: Blob) => blob.arrayBuffer().then(buffer => new Uint8Array(buffer));
const zipBlob = (bytes: Uint8Array) => new Blob([bytes as Uint8Array<ArrayBuffer>], { type: "application/zip" });

export function createReportExporter(deps: ExporterDeps): ReportExporter {
  const now = deps.now ?? (() => new Date());
  const idle = deps.whenIdle ?? (task => void browserIdle(task, PRELOAD_FALLBACK_MS));
  const chartView = deps.chartView ?? (() => DEFAULT_CHART_VIEW);
  /** Descargas que se están preparando. */
  const inFlight = new Set<DownloadId>();
  const figures = new WeakMap<AuditResult, Promise<ReportImages>>();

  function document(result: AuditResult, issuedAt: Date): ReportDocument {
    return buildReport({ result, passengers: deps.passengers(result), design: designName(result.config), issuedAt });
  }

  function reportImages(result: AuditResult): Promise<ReportImages> {
    const cached = figures.get(result);
    if (cached) return cached;

    const options = chartOptions(result);
    const images = chartImages
      .load()
      .then(({ renderChartImage }) => Promise.all(FIGURES.map(kind => renderChartImage(kind, result.history, options))))
      .then(urls => Object.fromEntries(FIGURES.map((kind, index) => [kind, urls[index]])));
    figures.set(result, images);
    images.catch(() => figures.delete(result));
    return images;
  }

  async function chartFiles(result: AuditResult, design: string, date: Date, folder = ""): Promise<BundleFile[]> {
    const options = chartOptions(result);
    const { renderChartImage } = await chartImages.load();
    return Promise.all(
      chartImageJobs(chartView(), design, date, folder).map(async ({ name, spec, title }) => ({
        name,
        data: dataUrlBytes(await renderChartImage(spec.kind, result.history, { ...options, ...spec }, undefined, title))
      }))
    );
  }

  const actions: Record<DownloadId, (result: AuditResult, date: Date) => Promise<void>> = {
    async pdf(result, date) {
      const doc = document(result, date);
      downloadBlob(reportFileName("pdf", doc.design, date), await reportPdfBlob(doc, await reportImages(result)));
    },
    async html(result, date) {
      const doc = document(result, date);
      downloadText(reportFileName("html", doc.design, date), reportHtml(doc, await reportImages(result)), "text/html");
    },
    async print(result, date) {
      await printDocument(reportHtml(document(result, date), await reportImages(result)));
    },
    async csv(result, date) {
      downloadText(reportFileName("csv", designName(result.config), date), reportCsv(result), "text/csv");
    },
    async json(result, date) {
      downloadJson(reportFileName("json", designName(result.config), date), reportJson(result, date));
    },
    async charts(result, date) {
      const design = designName(result.config);
      downloadBlob(reportFileName("charts", design, date), zipBlob(await zipFiles(await chartFiles(result, design, date))));
    },
    async all(result, date) {
      const doc = document(result, date);
      const images = await reportImages(result);
      const files: BundleFile[] = [
        { name: reportFileName("pdf", doc.design, date), data: await blobBytes(await reportPdfBlob(doc, images)) },
        { name: reportFileName("html", doc.design, date), data: reportHtml(doc, images) },
        { name: reportFileName("csv", doc.design, date), data: reportCsv(result) },
        { name: reportFileName("json", doc.design, date), data: JSON.stringify(reportJson(result, date), null, 2) },
        ...(await chartFiles(result, doc.design, date, "graficas/"))
      ];
      downloadBlob(reportFileName("all", doc.design, date), zipBlob(await zipFiles(files)));
    }
  };

  async function run(id: DownloadId, issuedAt?: Date): Promise<void> {
    if (inFlight.has(id)) return;
    const result = deps.result();
    const retry = () => void run(id, issuedAt);
    if (!result) {
      deps.onError(NO_RESULT, retry);
      return;
    }
    inFlight.add(id);
    deps.onProgress?.(PROGRESS[id]);
    try {
      await actions[id](result, issuedAt ?? now());
      const done = DONE[id];
      if (done) deps.onDone?.(done);
    } catch {
      deps.onError(FAILURES[id], retry);
    } finally {
      inFlight.delete(id);
      if (inFlight.size === 0) deps.onProgress?.(null);
    }
  }

  const ids = Object.keys(DOWNLOAD_LABELS) as DownloadId[];
  return {
    items: ids.map(id => ({ id, label: DOWNLOAD_LABELS[id], run: (issuedAt?: Date) => run(id, issuedAt) })),
    document,
    reportImages,
    preload: () => idle(preloadPdf)
  };
}
