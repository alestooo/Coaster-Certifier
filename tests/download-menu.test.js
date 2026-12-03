import { describe, test, expect } from "vitest";
import { downloadMenu, reportDownloadMenu } from "../src/components/lab/download-menu.ts";
import { DOWNLOAD_LABELS } from "../src/lib/report/exporter.ts";

const ITEMS = Object.entries(DOWNLOAD_LABELS).map(([id, label]) => ({ id, label, run: () => Promise.resolve() }));

describe("Menú «Descargar» del informe (retoques: solo lo del informe)", () => {
  test("el informe abierto ofrece solo PDF, página web e imprimir, en ese orden", () => {
    expect(reportDownloadMenu(ITEMS).map(item => item.id)).toEqual(["pdf", "html", "print"]);
  });

  test("el dictamen sigue ofreciendo todas las descargas", () => {
    expect(downloadMenu(ITEMS).map(item => item.id)).toEqual(["pdf", "html", "print", "csv", "json", "charts", "all"]);
  });

  test("lo que se descarga desde el informe lleva su emisión", () => {
    const issuedAt = new Date(2026, 11, 3, 9, 15);
    const received = [];
    const items = ITEMS.map(item => ({ ...item, run: date => (received.push(date), Promise.resolve()) }));

    reportDownloadMenu(items, () => issuedAt)[0].onSelect();

    expect(received).toEqual([issuedAt]);
  });
});
