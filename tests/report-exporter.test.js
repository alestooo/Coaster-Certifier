import { describe, test, expect } from "vitest";
import { createReportExporter, DOWNLOAD_LABELS, reportJson } from "../src/lib/report/exporter.ts";
import { scenarioConfig } from "./report-helpers.js";
import { auditResultFor } from "./helpers.js";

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
});
