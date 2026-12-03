import { describe, test, expect } from "vitest";
import { MAPS } from "../src/game/maps.ts";
import { MAX_TRACK_ELEMENTS } from "../src/physics/track/elements.js";
import { fieldByKey } from "../src/lib/field-definitions.ts";
import { optimizationVariables, resolveConfig, findScenario } from "../src/physics/index.js";

describe("Textos viejos del barrido (bloque 8)", () => {
  test("«Personalizado» no promete los límites viejos (3 loops, 9 puntos)", () => {
    const custom = MAPS.find(map => map.id === "custom");

    expect(`${custom.description} ${custom.tag}`).not.toMatch(/tres loops|3 loops|9 puntos/);
    expect(custom.tag).toBe(`Hasta ${MAX_TRACK_ELEMENTS} elementos`);
  });

  test("la ayuda de la colina no habla de una barra sobre ella", () => {
    expect(fieldByKey("hillHeight").help).not.toMatch(/barra/);
    expect(fieldByKey("hillHeight").help).toMatch(/menú de la colina/);
  });

  test("el área de arrastre se escribe C_d·A (solo «d» abajo)", () => {
    expect(fieldByKey("airDragArea").symbol).toBe("C_d·A");
    expect(fieldByKey("friction").help).not.toContain("C_dA");
  });

  test("el amortiguador del resorte se llama c en el optimizador, como en Frenado", () => {
    const config = resolveConfig({ ...findScenario("certification").config, brakeMode: "spring" });
    const damping = optimizationVariables(config).find(variable => variable.key === "springDamping");

    expect(damping?.symbol).toBe("c");
  });
});
