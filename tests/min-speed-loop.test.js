import { describe, test, expect } from "vitest";
import { resolveConfig, runSimulation, recommendationSearch } from "../src/physics/index.js";
import { targetedPatches } from "../src/physics/recommendations/index.js";

/** Recorre un generador hasta el final y devuelve su resultado. */
function drain(generator) {
  let step = generator.next();
  while (!step.done) step = generator.next();
  return step.value;
}

const LOOP_HEIGHT = 24;
const LOOP_TOP_RADIUS = 6;

/** Personalizado con un loop más alto que la salida: el tren se queda sin rapidez subiendo el loop. */
function stallingInLoop() {
  const base = resolveConfig({ mapId: "custom" });
  const track = [
    base.track[0],
    // La caída es larga: con más H el valle no pasa de la carga máxima.
    { type: "point", x: 80, y: 0 },
    { type: "point", x: 150, y: 0, loop: { height: LOOP_HEIGHT, topRadius: LOOP_TOP_RADIUS } },
    { type: "point", x: 200, y: 0 },
    { type: "end", x: 280 }
  ];
  return resolveConfig({ ...base, track, initialHeight: 10, contactModel: "safety-wheels" });
}

describe("Rapidez insuficiente dentro de un loop (pendiente 88)", () => {
  test("la candidata de H alcanza a pasar la cima del loop (cima + R/2), no solo los puntos", () => {
    // Arrange
    const config = stallingInLoop();
    const run = runSimulation(config);
    expect(run.verdict.violations[0]?.code).toBe("min-speed");

    // Act
    const heights = targetedPatches(config, run).flatMap(patch => (typeof patch.initialHeight === "number" ? [patch.initialHeight] : []));

    // Assert
    expect(heights.length).toBeGreaterThan(0);
    for (const height of heights) expect(height).toBeGreaterThan(LOOP_HEIGHT + LOOP_TOP_RADIUS / 2);
  });

  test("hay una corrección verificada que sube H", () => {
    // Arrange
    const config = stallingInLoop();

    // Act
    const { recommendations } = drain(recommendationSearch(config));

    // Assert
    const raisesHeight = recommendations.find(recommendation => recommendation.config.initialHeight > config.initialHeight);
    expect(raisesHeight).toBeDefined();
    expect(runSimulation(raisesHeight.config).verdict.approved).toBe(true);
  }, 120_000);
});
