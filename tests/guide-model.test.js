import { describe, test, expect } from "vitest";
import { MODEL_CARDS } from "../src/lib/guide-model.ts";
import { rich } from "../src/lib/report/rich.ts";
import { resolveConfig, findScenario, runSimulation } from "../src/physics/index.js";

/** Oraciones de un texto: cada punto final (no los decimales ni «m·g»). */
const sentences = text => text.split(/[.!?](?:\s|$)/).filter(part => part.trim().length > 0).length;

describe("«Modelo» de la Guía en tarjetas", () => {
  test("nueve tarjetas en el orden del spec, cada una con título, una o dos oraciones y fórmula", () => {
    expect(MODEL_CARDS.map(card => card.id)).toEqual(["train", "forces", "motion", "load", "integration", "elements", "energy", "optimization", "validation"]);
    for (const card of MODEL_CARDS) {
      expect(card.title.length, card.id).toBeGreaterThan(0);
      expect(sentences(card.text), `${card.id}: ${card.text}`).toBeGreaterThanOrEqual(1);
      expect(sentences(card.text), `${card.id}: ${card.text}`).toBeLessThanOrEqual(2);
      expect(card.formulas.length, card.id).toBeGreaterThan(0);
    }
  });

  test("cada fórmula es un renglón propio: sin espacios dobles como separador (pendiente 275)", () => {
    for (const card of MODEL_CARDS) {
      for (const formula of card.formulas) {
        expect(formula.length, card.id).toBeGreaterThan(0);
        expect(formula, card.id).toBe(formula.trim());
        expect(formula, card.id).not.toMatch(/\s{2,}/);
      }
    }
    expect(MODEL_CARDS.find(card => card.id === "load").formulas).toHaveLength(3);
  });

  test("las fórmulas usan subíndices reales", () => {
    for (const id of ["forces", "motion", "load", "energy"]) {
      const card = MODEL_CARDS.find(item => item.id === id);
      expect(card.formulas.some(formula => rich(formula).some(run => run.sub)), `${id}: ${card.formulas}`).toBe(true);
    }
  });

  const card = id => MODEL_CARDS.find(item => item.id === id);
  const formulaText = item => item.formulas.join(" · ");
  const topSpeed = config => Math.max(...runSimulation(config).history.map(state => Math.abs(state.velocity)));

  test("la Energía solo dice que la masa no cambia la rapidez cuando no hay aire, lanzadores, frenos de ajuste ni resorte", () => {
    // Arrange: el anexo no tiene nada de eso; con aire, la masa sí cambia la rapidez.
    const annex = resolveConfig(findScenario("certification").config);
    const withAir = { ...annex, airDragArea: 0.8 };

    // Act
    const annexSpeeds = [annex.mass, 2 * annex.mass].map(mass => topSpeed({ ...annex, mass }));
    const airSpeeds = [withAir.mass, 2 * withAir.mass].map(mass => topSpeed({ ...withAir, mass }));

    // Assert
    expect(annexSpeeds[1]).toBeCloseTo(annexSpeeds[0], 9);
    expect(airSpeeds[1]).toBeGreaterThan(airSpeeds[0] + 0.01);
    expect(card("energy").text).toMatch(/sin aire, lanzadores, frenos de ajuste ni resorte/i);
  }, 60_000);

  test("las fuerzas que frenan van con su tamaño: la ecuación las resta y ninguna fórmula les pone signo menos", () => {
    expect(formulaText(card("motion"))).toContain("− F_{ajuste}");
    expect(formulaText(card("motion"))).toContain("− F_{resorte}");
    expect(formulaText(card("elements"))).toContain("F_{ajuste} = c·v");
    for (const item of MODEL_CARDS) expect(formulaText(item), item.id).not.toMatch(/= −c·v/);
  });

  test("no se pierde nada de lo que decía el modelo: c por carro en el tren articulado y el tren de un carro contra la partícula", () => {
    expect(card("elements").text).toMatch(/c por carro/);
    expect(card("validation").text).toMatch(/un carro contra el modelo de partícula/);
  });

  test("«Validación» no usa jerga de desarrollo: nombra la descarga del CSV", () => {
    expect(card("validation").text).not.toMatch(/modelo anterior|script headless/);
    expect(card("validation").text).toMatch(/Datos de cada instante \(CSV\)/);
  });
});

describe("La física que salió de los paneles está en la Guía", () => {
  test("«El tren» dice qué suman los asientos vacíos y qué cuenta de un pasajero", () => {
    const train = MODEL_CARDS.find(card => card.id === "train");

    expect(train.text).toMatch(/asientos vacíos/);
    expect(train.text).toMatch(/solo cuenta (su|la) masa/);
  });
});

