import { describe, test, expect, vi, afterEach } from "vitest";
import { createReportExporter, DOWNLOAD_LABELS, reportJson, chartImageJobs } from "../src/lib/report/exporter.ts";
import { scenarioConfig } from "./report-helpers.js";
import { auditResultFor } from "./helpers.js";
import { createPassenger } from "../src/game/passengers.ts";
import { plain } from "../src/lib/report/rich.ts";

describe("exportador de descargas", () => {
  test("ofrece las siete descargas en orden", () => {
    const exporter = createReportExporter({ result: () => null, passengers: () => [], onError: () => {} });
    expect(exporter.items.map(item => item.id)).toEqual(["pdf", "html", "print", "csv", "json", "charts", "all"]);
    expect(exporter.items.map(item => item.label)).toEqual([
      "Informe (PDF)",
      "Informe como página web (HTML)",
      "Imprimir…",
      "Datos de cada instante (CSV)",
      "Dictamen (JSON)",
      "Gráficas (PNG, ZIP)",
      "Todo (ZIP)"
    ]);
    expect(Object.keys(DOWNLOAD_LABELS)).toHaveLength(7);
  });

  test("sin dictamen, cada descarga avisa y no descarga nada", async () => {
    const errors = [];
    const exporter = createReportExporter({ result: () => null, passengers: () => [], onError: message => errors.push(message) });
    for (const item of exporter.items) await item.run();
    expect(errors).toEqual(Array(7).fill("Todavía no hay un dictamen para descargar."));
  });

  test("avisa mientras prepara cada descarga y deja de avisar al terminar, aunque falle", async () => {
    const result = await auditResultFor(scenarioConfig("certification"));
    const progress = [];
    const errors = [];
    // En Node no hay documento: la descarga falla después de preparar los datos.
    const exporter = createReportExporter({ result: () => result, passengers: () => [], onError: message => errors.push(message), onProgress: label => progress.push(label) });
    await exporter.items.find(item => item.id === "csv").run();
    expect(progress).toEqual(["Preparando los datos…", null]);
    expect(errors).toEqual(["No se pudieron preparar los datos."]);
  });

  describe("con un documento donde descargar (retoques: avisar cuando la descarga está lista)", () => {
    afterEach(() => vi.unstubAllGlobals());

    test("al terminar bien, avisa qué se descargó; si falla, no", async () => {
      const result = await auditResultFor(scenarioConfig("certification"));
      const done = [];
      const errors = [];
      const exporter = createReportExporter({ result: () => result, passengers: () => [], onError: message => errors.push(message), onDone: message => done.push(message) });
      vi.stubGlobal("document", { createElement: () => ({ click() {} }) });

      await exporter.items.find(item => item.id === "csv").run();
      await exporter.items.find(item => item.id === "json").run();
      vi.unstubAllGlobals();
      await exporter.items.find(item => item.id === "csv").run();

      expect(done).toEqual(["Datos descargados (CSV)", "Dictamen descargado (JSON)"]);
      expect(errors).toEqual(["No se pudieron preparar los datos."]);
    });
  });

  test("el informe lista los pasajeros del resultado auditado, no los que se están editando", async () => {
    const result = await auditResultFor(scenarioConfig("certification"));
    const audited = [createPassenger(1), createPassenger(2)];
    const editing = [createPassenger(1), createPassenger(2), createPassenger(3)];
    const exporter = createReportExporter({ result: () => result, passengers: of => (of === result ? audited : editing), onError: () => {} });
    const tren = exporter.document(result, new Date(2026, 11, 2, 12, 0)).meta.find(item => item.label === "Tren");
    expect(plain(tren.value)).toContain("2 pasajeros");
  });

  test("pedir otra vez una descarga que se está preparando no la repite", async () => {
    const result = await auditResultFor(scenarioConfig("certification"));
    const errors = [];
    const exporter = createReportExporter({ result: () => result, passengers: () => [], onError: message => errors.push(message) });
    const csv = exporter.items.find(item => item.id === "csv");
    await Promise.all([csv.run(), csv.run()]);
    // En Node no hay documento: la única que corrió falla al descargar.
    expect(errors).toHaveLength(1);
  });

  test("con dos descargas a la vez, el aviso de progreso se quita recién cuando terminan las dos", async () => {
    const result = await auditResultFor(scenarioConfig("certification"));
    const progress = [];
    const exporter = createReportExporter({ result: () => result, passengers: () => [], onError: () => {}, onProgress: label => progress.push(label) });
    const [csv, json] = ["csv", "json"].map(id => exporter.items.find(item => item.id === id));
    await Promise.all([csv.run(), json.run()]);
    expect(progress).toEqual(["Preparando los datos…", "Preparando el dictamen…", null]);
  });

  test("la precarga del motor del PDF espera a que el navegador esté ocioso", () => {
    const idle = [];
    const exporter = createReportExporter({ result: () => null, passengers: () => [], onError: () => {}, whenIdle: task => idle.push(task) });
    exporter.preload();
    expect(idle).toHaveLength(1);
  });

  test("sin dictamen no hay aviso de progreso", async () => {
    const progress = [];
    const exporter = createReportExporter({ result: () => null, passengers: () => [], onError: () => {}, onProgress: label => progress.push(label) });
    await exporter.items[0].run();
    expect(progress).toEqual([]);
  });

  test("el JSON trae el diseño, la configuración, el dictamen y la vía", async () => {
    const result = await auditResultFor(scenarioConfig("certification"));
    const json = reportJson(result, new Date(Date.UTC(2026, 11, 2, 15, 0)));
    expect(json.generatedAt).toBe("2026-12-02T15:00:00.000Z");
    expect(json.map).toBe("Trazado del anexo");
    expect(json.config).toBe(result.config);
    expect(json.verdict).toBe(result.verdict);
    expect(json.track.markers.map(marker => marker.label)).toContain("A");
  });

  test("las imágenes del ZIP son las ocho del panel, con su eje y la personalizada", () => {
    const jobs = chartImageJobs({ xAxis: "distance", custom: { y: "speed", x: "height" } }, "Trazado del anexo", new Date(2026, 11, 3, 9, 5), "graficas/");

    expect(jobs).toHaveLength(8);
    expect(jobs[0]).toEqual({ name: "graficas/grafica-speed-trazado-del-anexo-2026-12-03-0905.png", spec: { kind: "speed", xAxis: "distance" }, title: "Rapidez" });
    expect(jobs[7].name).toBe("graficas/grafica-personalizada-speed-vs-height-trazado-del-anexo-2026-12-03-0905.png");
    expect(jobs[7].title).toBe("Rapidez vs. altura");
  });
});
