import { describe, test, expect } from "vitest";
import { checkDesignConditions, carFitCheck, resolveConfig, DEFAULT_LIFT } from "../src/physics/index.js";
import { designCheckText } from "../src/lib/design-checks-text";
import { findScenario } from "../src/physics/scenarios.js";

/** Trazado del anexo (escenario de certificación), con loop, colina y frenos. */
const ANNEX = findScenario("certification").config;

describe("Texto de las condiciones de diseño", () => {
  test("las condiciones de diseño se escriben con coma decimal", () => {
    const configs = [ANNEX, { ...ANNEX, brakeMode: "spring" }];

    for (const config of configs) {
      const texts = checkDesignConditions(config).map(designCheckText);

      expect(texts.length).toBeGreaterThan(0);
      for (const text of texts) {
        expect(text.detail).not.toMatch(/\d\.\d/);
        expect(text.detail).toMatch(/\d,\d/);
        expect(text.name.length).toBeGreaterThan(0);
      }
    }
  });

  test("el radio mínimo para los carros se escribe con coma y nombra la curva", () => {
    const tight = resolveConfig({
      initialHeight: 20,
      trackWidth: 160,
      track: [
        { type: "start", lift: { ...DEFAULT_LIFT } },
        { type: "point", x: 40, y: 0 },
        { type: "point", x: 60, y: 0, loop: { height: 2, topRadius: 0.5 } },
        { type: "end", x: 140 }
      ]
    });
    const text = designCheckText(carFitCheck(tight));

    expect(text.name).toBe("Radio mínimo para carros de 2,8 m");
    expect(text.detail).toBe("0,50 m en Loop 1 frente a 3,00 m mínimos en curvas cóncavas");
  });

  test("el detalle compara el valor con el requerido en metros para el loop", () => {
    const loop = checkDesignConditions(ANNEX).find(check => check.id.startsWith("loop-"));
    if (!loop) throw new Error("El anexo tiene un loop");

    expect(designCheckText(loop).detail).toMatch(/^[\d ]+,\d{2} m frente a [\d ]+,\d{2} m requeridos$/);
  });
});
