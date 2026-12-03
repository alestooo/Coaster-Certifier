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

    // Las alturas con los decimales de H (paso 0,5 → 1).
    expect(designCheckText(loop).detail).toMatch(/^[\d ]+,\d m frente a [\d ]+,\d m requeridos$/);
  });

  test("cada comparación usa los decimales del paso del valor de diseño que compara", () => {
    const check = (id, actual, limit) => designCheckText({ id, name: "x", detail: "", formula: "", ok: true, severity: "error", actual, limit }).detail;

    expect(check("loop-B", 31.274, 25)).toBe("31,3 m frente a 25,0 m requeridos");
    expect(check("crest-1", 31.274, 18)).toBe("31,3 m frente a 18,0 m de la cresta");
    expect(check("brake-comfort", 6, 9.81)).toBe("6,0 m/s² frente a 9,8 m/s²");
    expect(check("spring-capacity", 1.234, 1.5)).toBe("1,2 m frente a 1,5 m permitidos");
  });
});

