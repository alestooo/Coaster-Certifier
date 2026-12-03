import { describe, test, expect } from "vitest";
import { designKey } from "../src/lib/design-key.ts";
import { resolveConfig, findScenario } from "../src/physics/index.js";

/** El mismo objeto con las claves en orden inverso, en todos los niveles. */
function reversed(value) {
  if (Array.isArray(value)) return value.map(reversed);
  if (value === null || typeof value !== "object") return value;
  return Object.fromEntries(Object.keys(value).reverse().map(key => [key, reversed(value[key])]));
}

describe("designKey: la identidad de un diseño", () => {
  test("no depende del orden de las claves, en ningún nivel", () => {
    expect(designKey({ a: 1, b: { c: 2, d: 3 } })).toBe(designKey({ b: { d: 3, c: 2 }, a: 1 }));
  });

  test("normaliza los números", () => {
    expect(designKey({ x: 0.1 + 0.2 })).toBe(designKey({ x: 0.3 }));
    expect(designKey({ x: -0 })).toBe(designKey({ x: 0 }));
    expect(designKey({ x: 1 })).not.toBe(designKey({ x: 1.0001 }));
  });

  test("los no finitos se distinguen entre sí y de null", () => {
    const keys = [NaN, Infinity, -Infinity, null].map(x => designKey({ x }));
    expect(new Set(keys).size).toBe(4);
  });

  test("los arreglos conservan el orden y lo indefinido se omite", () => {
    expect(designKey([1, 2])).not.toBe(designKey([2, 1]));
    expect(designKey({ a: 1, b: undefined })).toBe(designKey({ a: 1 }));
  });

  test("dos configuraciones del anexo resueltas por separado, una con las claves invertidas, tienen la misma clave", () => {
    const scenario = findScenario("certification");
    const first = resolveConfig(scenario.config);
    const second = reversed(resolveConfig(scenario.config));

    expect(Object.keys(second)[0]).not.toBe(Object.keys(first)[0]);
    expect(designKey(second)).toBe(designKey(first));
  });

  test("otra configuración tiene otra clave", () => {
    const scenario = findScenario("certification");
    const base = resolveConfig(scenario.config);
    const taller = resolveConfig({ ...scenario.config, initialHeight: base.initialHeight + 1 });

    expect(designKey(taller)).not.toBe(designKey(base));
  });
});
