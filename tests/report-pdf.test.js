import { describe, test, expect, beforeAll } from "vitest";
import { createRequire } from "node:module";
import { deflateSync, crc32 } from "node:zlib";
import { readFileSync } from "node:fs";
import { pdfDefinition, runsToPdf, PDF_LAYOUT } from "../src/lib/report/pdf-definition.ts";
import { REPORT_COLORS } from "../src/lib/report/palette.ts";
import { rich } from "../src/lib/report/rich.ts";
import { reportFor, scenarioConfig, longCustomConfig, zonesConfig } from "./report-helpers.js";

const require = createRequire(import.meta.url);
const pdfmake = require("pdfmake");
const Roboto = require("pdfmake/fonts/Roboto");
const fontkit = require("fontkit");

pdfmake.addFonts(Roboto);
pdfmake.setUrlAccessPolicy(() => false);
pdfmake.setLocalAccessPolicy(path => path.includes("pdfmake"));

/** PNG liso de ancho × alto, como data URL (para las figuras de prueba). */
function pngDataUrl(width, height) {
  const chunk = (type, data) => {
    const body = Buffer.concat([Buffer.from(type, "latin1"), data]);
    const length = Buffer.alloc(4);
    length.writeUInt32BE(data.length);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(body));
    return Buffer.concat([length, body, crc]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.set([8, 2, 0, 0, 0], 8);
  const rows = Buffer.alloc((width * 3 + 1) * height, 0xee);
  for (let row = 0; row < height; row++) rows[row * (width * 3 + 1)] = 0;
  const png = Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", header), chunk("IDAT", deflateSync(rows)), chunk("IEND", Buffer.alloc(0))]);
  return `data:image/png;base64,${png.toString("base64")}`;
}

const IMAGE = pngDataUrl(160, 90);
const IMAGES = { load: IMAGE, speed: IMAGE, energy: IMAGE };

/** Recorre la definición y devuelve cada nodo. */
function nodes(value, found = []) {
  if (Array.isArray(value)) value.forEach(item => nodes(item, found));
  else if (value && typeof value === "object") {
    found.push(value);
    Object.values(value).forEach(item => nodes(item, found));
  }
  return found;
}

/** Todo texto de la definición (cuerpo, encabezado y pie). */
function definitionText(definition) {
  const parts = [definition.content, definition.header(2, 3), definition.footer(1, 3)];
  return nodes(parts).flatMap(node => (typeof node.text === "string" ? [node.text] : []));
}

async function pdfBytes(definition) {
  return pdfmake.createPdf(definition).getBuffer();
}

const pageCount = bytes => (bytes.toString("latin1").match(/\/Type\s*\/Page[^s]/g) ?? []).length;

let anexo, rejected, long, zones;

beforeAll(async () => {
  anexo = await reportFor(scenarioConfig("certification"));
  rejected = await reportFor(scenarioConfig("spring-ideal", { trainCars: 12 }), "Resorte ideal con doce carros");
  long = await reportFor(longCustomConfig(), "Personalizado largo");
  zones = await reportFor(zonesConfig(), "Diseño basado en «Trazado del anexo»");
});

describe("definición del PDF", () => {
  test("hoja A4 con márgenes de 18 mm", () => {
    const definition = pdfDefinition(anexo.doc, IMAGES);
    expect(definition.pageSize).toBe("A4");
    expect(definition.pageMargins).toEqual(PDF_LAYOUT.margins);
    expect(PDF_LAYOUT.margins[0]).toBe(51);
    expect(definition.info.title).toBe("Informe de certificación · Trazado del anexo");
  });

  test("pie con número de página y encabezado desde la segunda", () => {
    const definition = pdfDefinition(anexo.doc, IMAGES);
    const footer = JSON.stringify(definition.footer(1, 3));
    expect(footer).toContain("página 1 de 3");
    expect(footer).toContain("Coaster-Certifier · Informe de certificación · Trazado del anexo");
    expect(definition.header(1, 3)).toBeNull();
    expect(JSON.stringify(definition.header(2, 3))).toContain("Trazado del anexo");
  });

  test("las tablas de datos repiten el encabezado, no lo dejan solo al pie de una página y no parten filas", () => {
    const definition = pdfDefinition(long.doc, IMAGES);
    const tables = nodes(definition.content).filter(node => node.style === "dataTable");
    const blocks = long.doc.sections.flatMap(part => part.blocks).filter(block => block.kind === "table");
    expect(tables).toHaveLength(blocks.length);
    for (const node of tables) {
      expect(node.table.headerRows).toBe(1);
      expect(node.table.keepWithHeaderRows).toBe(1);
      expect(node.table.dontBreakRows).toBe(true);
    }
  });

  test("las figuras ocupan el ancho útil y sin imagen queda el pie", () => {
    const withImages = nodes(pdfDefinition(anexo.doc, IMAGES).content).filter(node => typeof node.image === "string");
    expect(withImages).toHaveLength(3);
    for (const node of withImages) expect(node.width).toBe(PDF_LAYOUT.contentWidth);
    expect(nodes(pdfDefinition(anexo.doc, {}).content).filter(node => typeof node.image === "string")).toHaveLength(0);
    expect(definitionText(pdfDefinition(anexo.doc, {}))).toContain("Figura 2. Rapidez en función del tiempo.");
  });

  test("un título sin nada después en su página pasa a la siguiente", () => {
    const definition = pdfDefinition(anexo.doc, IMAGES);
    const heading = { headlineLevel: 1 };
    const query = following => ({ getFollowingNodesOnPage: () => following, getNodesOnNextPage: () => [], getPreviousNodesOnPage: () => [] });
    expect(definition.pageBreakBefore(heading, query([]))).toBe(true);
    expect(definition.pageBreakBefore(heading, query([{ text: "algo" }]))).toBe(false);
    expect(definition.pageBreakBefore({ text: "párrafo" }, query([]))).toBe(false);
  });

  test("los colores del informe son los de los tokens", () => {
    const tokens = readFileSync(new URL("../src/styles/tokens.css", import.meta.url), "utf8");
    for (const [name, value] of Object.entries(REPORT_COLORS)) {
      const declared = new RegExp(`${name}:\\s*(#[0-9a-fA-F]{3,8})`).exec(tokens)?.[1];
      expect(declared?.toLowerCase(), name).toBe(value);
    }
  });

  test("los subíndices pasan como texto con sub", () => {
    expect(runsToPdf(rich("v_E"))).toEqual([{ text: "v" }, { text: "E", sub: true }]);
    expect(runsToPdf([{ text: "H", italic: true }])).toEqual([{ text: "H", italics: true }]);
  });
});

describe("PDF generado con pdfmake", () => {
  test("el anexo sale en varias páginas", async () => {
    const bytes = await pdfBytes(pdfDefinition(anexo.doc, IMAGES, { compress: false }));
    expect(bytes.subarray(0, 5).toString("latin1")).toBe("%PDF-");
    expect(pageCount(bytes)).toBeGreaterThanOrEqual(3);
  });

  test("un trazado de quince elementos o más ocupa más páginas sin romperse", async () => {
    expect(long.result.config.track.length).toBeGreaterThanOrEqual(15);
    const bytes = await pdfBytes(pdfDefinition(long.doc, IMAGES, { compress: false }));
    expect(pageCount(bytes)).toBeGreaterThanOrEqual(4);
  });

  test("un rechazo con doce carros y resorte también se genera", async () => {
    expect(rejected.doc.verdict.label).toBe("RECHAZADO");
    const bytes = await pdfBytes(pdfDefinition(rejected.doc, IMAGES, { compress: false }));
    expect(bytes.subarray(0, 5).toString("latin1")).toBe("%PDF-");
  });
});

describe("glifos de la fuente del PDF", () => {
  test("Roboto tiene cada carácter del informe", () => {
    const fonts = ["Roboto-Regular.ttf", "Roboto-Medium.ttf", "Roboto-Italic.ttf"].map(file => fontkit.openSync(require.resolve(`pdfmake/fonts/Roboto/${file}`)));
    const characters = new Set();
    for (const report of [anexo, rejected, long, zones]) {
      for (const text of definitionText(pdfDefinition(report.doc, {}))) for (const character of text) if (character.trim()) characters.add(character);
    }
    const missing = [...characters].filter(character => fonts.some(font => !font.hasGlyphForCodePoint(character.codePointAt(0))));
    expect(missing, `faltan: ${missing.map(character => `${character} U+${character.codePointAt(0).toString(16)}`).join(", ")}`).toEqual([]);
  });
});
