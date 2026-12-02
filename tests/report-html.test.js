import { describe, test, expect, beforeAll } from "vitest";
import { reportHtml, escapeHtml } from "../src/lib/report/html.ts";
import { reportFor, scenarioConfig } from "./report-helpers.js";

const IMAGE = "data:image/png;base64,iVBORw0KGgo=";

let anexo, tricky;

beforeAll(async () => {
  ({ doc: anexo } = await reportFor(scenarioConfig("certification")));
  ({ doc: tricky } = await reportFor(scenarioConfig("certification"), "<b>«X»</b> & 'y'"));
});

describe("informe como página web", () => {
  test("documento completo en español con su título", () => {
    const html = reportHtml(anexo, {});
    expect(html.startsWith("<!DOCTYPE html>")).toBe(true);
    expect(html).toContain('<html lang="es">');
    expect(html).toContain('<meta charset="utf-8">');
    expect(html).toContain("<title>Informe de certificación · Trazado del anexo</title>");
  });

  test("cada sección es un título numerado", () => {
    const html = reportHtml(anexo, {});
    for (const section of anexo.sections) expect(html).toContain(`<h2>${section.number}. ${escapeHtml(section.title)}</h2>`);
  });

  test("hoja A4 con márgenes de 18 mm al imprimir", () => {
    const html = reportHtml(anexo, {});
    expect(html).toMatch(/@page\s*\{[^}]*size:\s*A4/);
    expect(html).toMatch(/@page\s*\{[^}]*margin:\s*18mm/);
    expect(html).toMatch(/break-inside:\s*avoid/);
  });

  test("las figuras van incrustadas solo si hay imagen", () => {
    expect(reportHtml(anexo, { load: IMAGE, speed: IMAGE, energy: IMAGE })).toContain('<img src="data:image/png;base64,');
    expect(reportHtml(anexo, {})).not.toContain("<img");
    expect(reportHtml(anexo, {})).toContain("Figura 2. Rapidez en función del tiempo.");
  });

  test("el nombre del diseño se escapa", () => {
    const html = reportHtml(tricky, {});
    expect(html).toContain("&lt;b&gt;«X»&lt;/b&gt; &amp; &#39;y&#39;");
    expect(html).not.toContain("<b>«X»");
  });

  test("subíndices y superíndices reales", () => {
    const html = reportHtml(anexo, {});
    expect(html).toContain("v<sub>E</sub>");
    expect(html).toMatch(/<sup>2<\/sup>/);
  });

  test("sin scripts: es un documento para leer e imprimir", () => {
    expect(reportHtml(anexo, {})).not.toMatch(/<script/i);
  });
});

describe("escape de texto", () => {
  test("los cinco caracteres especiales", () => {
    expect(escapeHtml(`<a href="x">'&'</a>`)).toBe("&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;");
  });
});
