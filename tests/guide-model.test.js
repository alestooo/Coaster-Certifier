import { describe, test, expect } from "vitest";
import { MODEL_CARDS } from "../src/lib/guide-model.ts";
import { rich } from "../src/lib/report/rich.ts";

/** Oraciones de un texto: cada punto final (no los decimales ni «m·g»). */
const sentences = text => text.split(/[.!?](?:\s|$)/).filter(part => part.trim().length > 0).length;

describe("«Modelo» de la Guía en tarjetas", () => {
  test("nueve tarjetas en el orden del spec, cada una con título, una o dos oraciones y fórmula", () => {
    expect(MODEL_CARDS.map(card => card.id)).toEqual(["train", "forces", "motion", "load", "integration", "elements", "energy", "optimization", "validation"]);
    for (const card of MODEL_CARDS) {
      expect(card.title.length, card.id).toBeGreaterThan(0);
      expect(sentences(card.text), `${card.id}: ${card.text}`).toBeGreaterThanOrEqual(1);
      expect(sentences(card.text), `${card.id}: ${card.text}`).toBeLessThanOrEqual(2);
      expect(card.formula.trim().length, card.id).toBeGreaterThan(0);
    }
  });

  test("las fórmulas usan subíndices reales", () => {
    for (const id of ["forces", "motion", "load", "energy"]) {
      const card = MODEL_CARDS.find(item => item.id === id);
      expect(rich(card.formula).some(run => run.sub), `${id}: ${card.formula}`).toBe(true);
    }
  });
});
