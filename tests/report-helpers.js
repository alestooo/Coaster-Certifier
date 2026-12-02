import { findScenario, resolveConfig } from "../src/physics/index.js";
import { createPassenger } from "../src/game/passengers.ts";
import { insertAfter } from "../src/lib/track-edit.ts";
import { plain } from "../src/lib/report/rich.ts";
import { buildReport } from "../src/lib/report/model.ts";
import { auditResultFor } from "./helpers.js";

export const ISSUED = new Date(2026, 11, 2, 12, 23);
export const twoPassengers = [createPassenger(1), createPassenger(2)];

/**
 * Informe de una configuración, como lo arma el taller.
 * @param {Record<string, unknown>} input
 * @param {string} [design]
 */
export async function reportFor(input, design = "Trazado del anexo") {
  const result = await auditResultFor(input);
  return { result, doc: buildReport({ result, passengers: twoPassengers, design, issuedAt: ISSUED }) };
}

/** @param {string} id @param {Record<string, unknown>} [overrides] */
export const scenarioConfig = (id, overrides = {}) => ({ ...findScenario(id).config, ...overrides });

/**
 * Un personalizado de nueve puntos al que el editor le agrega puntos y
 * colinas hasta tener `count` elementos (el informe largo de las pruebas).
 */
export function longCustomConfig(count = 16) {
  const customPoints = Array.from({ length: 9 }, (_, index) => ({ x: index / 8, y: index === 0 ? 1 : 0, loopHeight: index === 3 ? 18 : 0, loopTopRadius: index === 3 ? 4 : 0 }));
  let config = resolveConfig({ mapId: "custom", initialHeight: 40, trackWidth: 600, friction: 0.005, brakingLength: 120, brakeDeceleration: 6, customPoints });
  for (let attempt = 0; config.track.length < count && attempt < 60; attempt++) {
    const result = insertAfter(config, 1 + (attempt % (config.track.length - 2)), attempt % 3 === 0 ? "hill" : "point");
    if (!("error" in result)) config = resolveConfig({ ...config, track: result.track });
  }
  return config;
}

/** El anexo con un lanzador y unos frenos de ajuste agregados con el editor. */
export function zonesConfig() {
  let config = resolveConfig(scenarioConfig("certification"));
  for (const kind of ["booster", "trim"]) {
    const result = insertAfter(config, 1, kind);
    if ("error" in result) throw new Error(result.error);
    config = resolveConfig({ ...config, track: result.track });
  }
  return config;
}

/** Todo texto plano del documento: ficha, indicadores, bloques y pie. */
export function allReportText(doc) {
  const texts = [doc.title, doc.design, doc.footer, doc.verdict.label, doc.verdict.headline];
  for (const item of doc.meta) texts.push(item.label, plain(item.value));
  for (const kpi of doc.kpis) texts.push(kpi.label, kpi.value, kpi.detail);
  for (const part of doc.sections) {
    texts.push(`${part.number}. ${part.title}`);
    for (const block of part.blocks) {
      if (block.kind === "paragraph") texts.push(plain(block.text));
      if (block.kind === "list") texts.push(...block.items.map(plain));
      if (block.kind === "subheading") texts.push(block.text);
      if (block.kind === "figure") texts.push(block.caption);
      if (block.kind === "definitions") for (const entry of block.items) texts.push(plain(entry.term), plain(entry.value));
      if (block.kind === "table") {
        texts.push(...block.columns.map(column => plain(column.label)));
        for (const row of block.rows) texts.push(...row.map(cell => plain(cell.text)));
      }
    }
  }
  return texts;
}
