import { describe, test, expect } from "vitest";
import { FIELD_STEPS, ELEMENT_STEPS, onFieldStep, toFieldStep } from "../src/physics/field-steps.js";
import { recommendationSearch, optimizeDesign, defaultVariables, optimizationVariables, writeVariable, candidateList, resolveConfig, findScenario, runSimulation, DEFAULT_CONFIG } from "../src/physics/index.js";
import { fieldByKey } from "../src/lib/field-definitions.ts";
import { POSITION, HEIGHT, LENGTH, POWER, ACCELERATION, DAMPING } from "../src/lib/element-values.ts";

/** Recorre un generador hasta el final y devuelve su resultado. */
function drain(generator) {
  let step = generator.next();
  while (!step.done) step = generator.next();
  return step.value;
}

/** Lee un campo de un elemento; los del loop van anidados. */
function elementValue(element, field) {
  if (field === "loopHeight") return element?.loop?.height;
  if (field === "loopTopRadius") return element?.loop?.topRadius;
  return element?.[field];
}

/** Los valores que cambiaron respecto del original y no caen en el paso de su campo. */
function offStep(original, candidate) {
  const off = [];
  for (const [key, step] of Object.entries(FIELD_STEPS)) {
    const value = candidate[key];
    if (typeof value === "number" && value !== original[key] && !onFieldStep(value, step)) off.push(`${key} = ${value}`);
  }
  candidate.track.forEach((element, index) => {
    for (const [field, step] of Object.entries(ELEMENT_STEPS[element.type] ?? {})) {
      const value = elementValue(element, field);
      const before = elementValue(original.track[index], field);
      if (typeof value === "number" && value !== before && !onFieldStep(value, step)) off.push(`${element.type} ${index}.${field} = ${value}`);
    }
  });
  return off;
}

describe("Los pasos de cada campo, en la física (pendiente 299)", () => {
  test("son los mismos que usa la interfaz", () => {
    for (const [key, step] of Object.entries(FIELD_STEPS)) expect(step, key).toBe(fieldByKey(key)?.step);
    expect(ELEMENT_STEPS.point).toEqual({ x: POSITION.step, y: HEIGHT.step, loopHeight: fieldByKey("loopHeight")?.step, loopTopRadius: fieldByKey("loopTopRadius")?.step });
    expect(ELEMENT_STEPS.hill).toEqual({ x: POSITION.step, height: fieldByKey("hillHeight")?.step, crestRadius: fieldByKey("hillCrestRadius")?.step });
    expect(ELEMENT_STEPS.booster).toEqual({ x: POSITION.step, y: HEIGHT.step, length: LENGTH.step, power: POWER.step * 1000, maxAcceleration: ACCELERATION.step });
    expect(ELEMENT_STEPS.trim).toEqual({ x: POSITION.step, y: HEIGHT.step, length: LENGTH.step, damping: DAMPING.step });
    expect(ELEMENT_STEPS.end).toEqual({ x: POSITION.step });
  });

  test("onFieldStep acepta los múltiplos del paso aun con el error de coma flotante", () => {
    expect(onFieldStep(0.3, 0.1)).toBe(true);
    expect(onFieldStep(16.5, 0.5)).toBe(true);
    expect(onFieldStep(16.125, 0.5)).toBe(false);
    expect(onFieldStep(0.0105, 0.001)).toBe(false);
  });
});

describe("Las correcciones caen en el paso de cada campo y siguen aprobando (pendiente 299)", () => {
  for (const id of ["circular-loop", "loop-contact", "stall", "brake-short"]) {
    test(`«${id}»: cada valor cambiado está en su paso`, () => {
      // Arrange
      const original = resolveConfig(findScenario(id).config);

      // Act
      const { recommendations } = drain(recommendationSearch(original));

      // Assert: hay correcciones, todas en el paso y aprobadas con la simulación completa
      expect(recommendations.length, id).toBeGreaterThan(0);
      for (const recommendation of recommendations) {
        expect(offStep(original, recommendation.config), id).toEqual([]);
        expect(runSimulation(recommendation.config).verdict.approved, id).toBe(true);
      }
    }, 120_000);
  }
});

describe("El resultado del optimizador cae en el paso de cada campo (pendiente 299)", () => {
  for (const objective of ["height", "maxLoad"]) {
    test(`objetivo «${objective}»: los valores cambiados están en su paso`, () => {
      // Arrange
      const config = resolveConfig(findScenario("certification").config);
      const variables = defaultVariables(config, runSimulation(config, { timeStep: 0.02 }), objective);

      // Act
      const result = drain(optimizeDesign(config, { objective, variables, budget: 60 }));

      // Assert
      expect(result.ok).toBe(true);
      expect(offStep(config, result.config)).toEqual([]);
      expect(runSimulation(result.config).verdict.approved).toBe(true);
    }, 120_000);
  }
});

describe("Bordes del rango fuera de la grilla (revisión final)", () => {
  test("si el paso cae fuera del rango, va al paso de adentro, como las manijas", () => {
    expect(toFieldStep(1000, 5000, undefined, [1000, 20_000_000])).toBe(5000);
    expect(toFieldStep(0.1, 0.5, undefined, [0.1, 80])).toBe(0.5);
    expect(toFieldStep(9.85, 0.1, 9, [0.1, 9.81])).toBe(9.8);
    expect(toFieldStep(9.84, 0.1, undefined, [0.1, 9.81])).toBe(9.8);
  });

  test("una corrección que lleva la desaceleración del freno al tope de 9,81 m/s² queda en 9,8 (no se descarta)", () => {
    // Arrange
    const original = resolveConfig(findScenario("brake-short").config);

    // Act
    const candidates = candidateList(original, [{ brakeDeceleration: 9.805 }]);

    // Assert
    expect(candidates.some(candidate => candidate.config.brakeDeceleration === 9.8)).toBe(true);
  });

  test("el optimizador guarda la potencia del lanzador en el paso de adentro del rango (5 kW, no 0 W)", () => {
    // Arrange
    const config = resolveConfig({
      ...DEFAULT_CONFIG,
      initialHeight: 5,
      track: [{ type: "start" }, { type: "point", x: 30, y: 0 }, { type: "booster", x: 40, y: 0, length: 60, power: 300_000, maxAcceleration: 5 }, { type: "point", x: 150, y: 0 }, { type: "end", x: 160 }]
    });

    // Act
    const written = writeVariable(config, "boosterPower:2", 1000);

    // Assert
    expect(written.track[2].power).toBe(5000);
  });

  test("los rangos del optimizador empiezan y terminan en la grilla del paso", () => {
    // Arrange
    const config = resolveConfig(findScenario("brake-short").config);

    // Act
    const variables = optimizationVariables(config, { annexRanges: false });

    // Assert
    const deceleration = variables.find(variable => variable.id === "brakeDeceleration");
    expect(deceleration.base[1]).toBe(9.8);
    for (const variable of variables.filter(item => item.element === undefined)) {
      const step = FIELD_STEPS[variable.key];
      if (!step) continue;
      expect(onFieldStep(variable.base[0], step), `${variable.id} ${variable.base[0]}`).toBe(true);
      expect(onFieldStep(variable.base[1], step), `${variable.id} ${variable.base[1]}`).toBe(true);
    }
  });
});
