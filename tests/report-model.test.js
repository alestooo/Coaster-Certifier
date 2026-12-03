import { describe, test, expect, beforeAll } from "vitest";
import { findScenario } from "../src/physics/index.js";
import { createPassenger } from "../src/game/passengers.ts";
import { formatNumber } from "../src/ui/format.ts";
import { rich, plain } from "../src/lib/report/rich.ts";
import { buildReport } from "../src/lib/report/model.ts";
import { auditResultFor } from "./helpers.js";
import { allReportText } from "./report-helpers.js";

const ISSUED = new Date(2026, 11, 2, 12, 23);
const twoPassengers = [createPassenger(1), createPassenger(2)];

/** @param {any} doc @param {string} label */
const value = (doc, label) => doc.meta.find(item => item.label === label).value;
/** @param {any} doc */
const titles = doc => doc.sections.map(section => section.title);
/** @param {any} doc @param {string} title */
const section = (doc, title) => doc.sections.find(item => item.title === title);
/** @param {any} item */
const subheadings = item => item.blocks.filter(block => block.kind === "subheading").map(block => block.text);

const allText = allReportText;
/** El texto plano de una sola sección del documento. */
const sectionText = (doc, title) => allText({ ...doc, sections: [section(doc, title)] }).join(" ");

/** @param {string} id @param {Record<string, unknown>} [overrides] */
async function docFor(id, overrides = {}, design = "Trazado del anexo") {
  const result = await auditResultFor({ ...findScenario(id).config, ...overrides });
  return { result, doc: buildReport({ result, passengers: twoPassengers, design, issuedAt: ISSUED }) };
}

let anexo, anexoDoc, sixCarsDoc, rejected, rejectedDoc, noBrakingDoc, springDoc;

beforeAll(async () => {
  ({ result: anexo, doc: anexoDoc } = await docFor("certification"));
  ({ doc: sixCarsDoc } = await docFor("certification", { trainCars: 6 }));
  ({ result: rejected, doc: rejectedDoc } = await docFor("circular-loop", {}, "Loop circular"));
  ({ doc: noBrakingDoc } = await docFor("stall", {}, "Sin energía"));
  ({ doc: springDoc } = await docFor("spring-damped", {}, "Resorte"));
});

describe("texto con subíndices", () => {
  test("rich separa subíndices y superíndices", () => {
    expect(rich("v_E")).toEqual([{ text: "v" }, { text: "E", sub: true }]);
    expect(rich("½·m·v_{E}^{2}")).toEqual([{ text: "½·m·v" }, { text: "E", sub: true }, { text: "2", sup: true }]);
    expect(rich("x_máx")).toEqual([{ text: "x" }, { text: "máx", sub: true }]);
    expect(rich("sin marcas")).toEqual([{ text: "sin marcas" }]);
    expect(plain(rich("h_{L}"))).toBe("hL");
  });
});

describe("modelo del informe", () => {
  test("ficha del informe aprobado", () => {
    expect(anexoDoc.verdict.label).toBe("APROBADO");
    expect(anexoDoc.verdict.approved).toBe(true);
    expect(anexoDoc.title).toBe("Informe de certificación");
    expect(anexoDoc.design).toBe("Trazado del anexo");
    expect(anexoDoc.meta.map(item => item.label)).toEqual(["Diseño", "Emitido", "Tren", "Masa total", "Criterios", "Elaborado con"]);
    expect(plain(value(anexoDoc, "Emitido"))).toBe("2 de diciembre de 2026, 12:23");
    expect(plain(value(anexoDoc, "Tren"))).toBe("1 carro · 2 pasajeros");
    expect(plain(value(anexoDoc, "Masa total"))).toBe(`${formatNumber(anexo.config.mass, 0)} kg`);
    expect(plain(value(anexoDoc, "Criterios"))).toBe("fuerza g mayor que 0 g y hasta 5,0 g · siempre apoyado");
    expect(plain(value(anexoDoc, "Elaborado con"))).toBe("Coaster-Certifier — Grupo A, Física I (FUN-18), Universidad CENFOTEC");
    expect(anexoDoc.footer).toBe("Coaster-Certifier · Informe de certificación · Trazado del anexo");
  });

  test("secciones en orden y numeradas; sin frenado se renumeran", () => {
    expect(titles(anexoDoc)).toEqual([
      "Resultado",
      "Gráficas",
      "Puntos de la pista",
      "Extremos del recorrido",
      "Frenado",
      "Tramos",
      "Condiciones de diseño",
      "Parámetros",
      "Método y supuestos"
    ]);
    expect(anexoDoc.sections.map(item => item.number)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect(titles(noBrakingDoc)).not.toContain("Frenado");
    expect(noBrakingDoc.sections.map(item => item.number)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  });

  test("gráficas: tres figuras numeradas", () => {
    const figures = section(anexoDoc, "Gráficas").blocks.filter(block => block.kind === "figure");
    expect(figures.map(figure => figure.chart)).toEqual(["load", "speed", "energy"]);
    expect(figures.map(figure => figure.caption.slice(0, 10))).toEqual(["Figura 1. ", "Figura 2. ", "Figura 3. "]);
  });

  test("resumen con cinco indicadores", () => {
    expect(anexoDoc.kpis.map(kpi => kpi.label)).toEqual(["Fuerza g máxima", "Fuerza g mínima", "Rapidez máxima", "Frenado", "Duración"]);
    expect(anexoDoc.kpis[0].value).toBe(`${formatNumber(anexo.report.maxG.value, 2)} g`);
    for (const kpi of anexoDoc.kpis) expect(["ok", "warn", "bad", "neutral"]).toContain(kpi.tone);
  });

  test("rechazado: sello y tabla de incumplimientos", () => {
    expect(rejectedDoc.verdict.label).toBe("RECHAZADO");
    const table = section(rejectedDoc, "Resultado").blocks.find(block => block.kind === "table");
    expect(table.columns.map(column => plain(column.label))).toEqual(["Condición", "Instante", "Tramo", "Posición s", "Valor", "Límite"]);
    expect(table.rows).toHaveLength(rejected.verdict.violations.length);
    for (const row of table.rows) expect(row).toHaveLength(6);
  });

  test("rechazado: la tabla de incumplimientos sigue la regla (límite con su paso, medidas con su precisión)", () => {
    const table = section(rejectedDoc, "Resultado").blocks.find(block => block.kind === "table");
    const [, time, , position, measured, limit] = table.rows[0].map(cell => plain(cell.text));

    expect(time).toMatch(/^\d+,\d s$/);
    expect(position).toMatch(/^\d+,\d m$/);
    expect(measured).toMatch(/^\d+,\d\d g$/);
    expect(limit).toBe("≤ 5,0 g");
  });

  test("extremos: las energías van en kJ, como en Tramos y Frenado", () => {
    const text = sectionText(anexoDoc, "Extremos del recorrido");

    expect(text).toMatch(/Energía inicial[^]*?\d+,\d kJ/);
    expect(text).not.toMatch(/\d J\b/);
  });

  test("la masa de un pasajero fuera del paso se lee como en su asiento", async () => {
    const passengers = [{ ...createPassenger(1), name: "Ana", mass: 72.5 }];
    const doc = buildReport({ result: anexo, passengers, design: "Trazado del anexo", issuedAt: ISSUED });

    expect(sectionText(doc, "Parámetros")).toContain("Ana (72,5 kg)");
  });

  test("tablas sin filas desparejas", () => {
    for (const part of [...anexoDoc.sections, ...rejectedDoc.sections, ...springDoc.sections]) {
      for (const block of part.blocks.filter(item => item.kind === "table")) {
        for (const row of block.rows) {
          const width = row.reduce((total, cell) => total + (cell.span ?? 1), 0);
          expect(width, `${part.title}: ${plain(row[0].text)}`).toBe(block.columns.length);
        }
      }
    }
  });

  test("parámetros agrupados y método sin la línea vieja", () => {
    expect(subheadings(section(anexoDoc, "Parámetros"))).toEqual(["Trazado y elementos", "Tren y pasajeros", "Frenado", "Reglas", "Simulación"]);
    const method = section(anexoDoc, "Método y supuestos").blocks[0];
    expect(method.kind).toBe("list");
    expect(method.items.length).toBeGreaterThanOrEqual(5);
    for (const text of allText(anexoDoc)) {
      expect(text).not.toMatch(/generado el|Proyecto de Física I|Coaster-Certifier · \d/);
      expect(text).not.toMatch(/\d\.\d/);
    }
  });

  test("los parámetros usan subíndices reales, sin guion bajo", () => {
    const params = section(springDoc, "Parámetros");
    const terms = params.blocks.filter(block => block.kind === "definitions").flatMap(block => block.items.map(item => item.term));
    expect(terms.length).toBeGreaterThan(10);
    for (const term of terms) expect(plain(term)).not.toContain("_");
    expect(terms.some(term => term.some(run => run.sub))).toBe(true);
  });

  test("frenado: límites con los decimales de su campo y medidas con uno", () => {
    const items = doc => {
      const block = section(doc, "Frenado").blocks.find(block => block.kind === "definitions");
      return Object.fromEntries(block.items.map(item => [plain(item.term), plain(item.value)]));
    };

    const station = items(anexoDoc);
    expect(station["Rapidez de entrada vE"]).toMatch(/^\d+,\d m\/s$/);
    expect(station["Distancia de detención"]).toMatch(/^\d+,\d m de \d+ m$/);
    expect(station["Margen restante"]).toMatch(/^\d+,\d m$/);
    expect(items(springDoc)["Compresión máxima"]).toMatch(/^\d+,\d m de \d+,\d m$/);
  });

  test("frenado: las energías van en kJ, como en la interfaz", () => {
    const block = section(anexoDoc, "Frenado").blocks.find(block => block.kind === "definitions");
    const energy = block.items.find(item => plain(item.term).startsWith("Energía por disipar"));

    expect(plain(energy.value)).toMatch(/^\d+,\d kJ$/);
  });

  test("resorte: compresión en el frenado", () => {
    const braking = section(springDoc, "Frenado");
    const labels = braking.blocks.find(block => block.kind === "definitions").items.map(item => plain(item.term));
    expect(labels).toContain("Compresión máxima");
  });

  test("tren de 6 carros", () => {
    expect(plain(value(sixCarsDoc, "Tren"))).toBe("6 carros · 2 pasajeros");
  });

  test("con varios carros, «Método y supuestos» dice cómo se dibuja el tren", () => {
    const text = doc => section(doc, "Método y supuestos").blocks[0].items.map(plain).join(" ");

    expect(text(sixCarsDoc)).toContain("se apoya en sus dos ejes");
    expect(text(sixCarsDoc)).toContain("barras de largo fijo");
    expect(text(sixCarsDoc)).toContain("hasta 10,7 cm");
    expect(text(anexoDoc)).not.toContain("barras de largo fijo");
  });

  test("si un carro no cabe en una curva, «Método y supuestos» no promete la cota del dibujo", async () => {
    const { doc } = await docFor("certification", { trainCars: 6, loopTopRadius: 2.9 });
    const text = section(doc, "Método y supuestos").blocks[0].items.map(plain).join(" ");

    expect(text).toContain("barras de largo fijo");
    expect(text).not.toContain("hasta 10,7 cm");
    expect(text).toContain("Loop 1");
    expect(text).toContain("más cerrada que el carro");
  });
});
