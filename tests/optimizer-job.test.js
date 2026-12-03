import { describe, test, expect } from "vitest";
import { OptimizerJob, optimizationKey } from "../src/lib/optimizer.svelte.ts";
import { designKey } from "../src/lib/design-key.ts";
import { resolveConfig, findScenario } from "../src/physics/index.js";

const annex = () => resolveConfig(findScenario("certification").config);
const HEIGHT = { objective: "height", variables: ["initialHeight", "brakingLength"], annexRanges: true, budget: 30 };

/** Espera a que el trabajo termine (o falle). */
async function settle(job, timeoutMs = 50_000) {
  const start = Date.now();
  while (job.status === "running" && Date.now() - start < timeoutMs) await new Promise(resolve => setTimeout(resolve, 20));
}

describe("Trabajo del optimizador", () => {
  test("sin Worker corre en el hilo principal, informa el progreso y termina con un resultado verificado", async () => {
    // Arrange: en Node no hay Worker.
    const job = new OptimizerJob();
    const config = resolveConfig(findScenario("certification").config);

    // Act
    job.start(config, { objective: "height", variables: ["initialHeight"], budget: 30 });
    expect(job.status).toBe("running");
    let tested = 0;
    const start = Date.now();
    while (job.status === "running" && Date.now() - start < 50_000) {
      tested = Math.max(tested, job.progress?.tested ?? 0);
      await new Promise(resolve => setTimeout(resolve, 5));
    }

    // Assert
    expect(job.status).toBe("done");
    expect(tested).toBeGreaterThan(0);
    expect(job.result?.ok).toBe(true);
    expect(job.result?.config.initialHeight).toBeLessThan(config.initialHeight);
  }, 60_000);

  test("detener corta la búsqueda y no deja resultado", async () => {
    const job = new OptimizerJob();

    job.start(resolveConfig(findScenario("certification").config), { objective: "maxLoad", variables: ["initialHeight"], budget: 300 });
    job.stop();
    await new Promise(resolve => setTimeout(resolve, 100));

    expect(job.status).toBe("idle");
    expect(job.result).toBeNull();
  });

  test("la clave de una optimización no depende del orden de los valores ni del presupuesto", () => {
    const config = annex();
    const key = optimizationKey(config, HEIGHT);

    expect(optimizationKey(config, { ...HEIGHT, variables: [...HEIGHT.variables].reverse(), budget: 80 })).toBe(key);
    expect(optimizationKey(config, { ...HEIGHT, objective: "length" })).not.toBe(key);
    expect(optimizationKey(config, { ...HEIGHT, annexRanges: false })).not.toBe(key);
    expect(optimizationKey(config, { ...HEIGHT, variables: ["initialHeight"] })).not.toBe(key);
  });

  test("con las mismas entradas, el resultado guardado se muestra sin buscar", async () => {
    // Arrange
    const job = new OptimizerJob();
    const config = annex();
    job.start(config, HEIGHT);
    await settle(job);
    expect(job.status).toBe("done");
    const result = job.result;

    // Act: las mismas entradas, con los valores en otro orden
    job.start(config, { ...HEIGHT, variables: [...HEIGHT.variables].reverse() });

    // Assert: en el mismo tick
    expect(job.status).toBe("done");
    expect(job.result).toBe(result);
    expect(job.isStored(config, HEIGHT)).toBe(true);
  }, 60_000);

  test("otro diseño no muestra el resultado guardado del anterior", async () => {
    // Arrange
    const job = new OptimizerJob();
    const config = annex();
    const other = resolveConfig({ ...findScenario("certification").config, initialHeight: config.initialHeight + 1 });
    job.start(config, HEIGHT);
    await settle(job);

    // Act + Assert
    job.select(other, HEIGHT);
    expect(job.status).toBe("idle");
    expect(job.result).toBeNull();
    expect(job.isStored(other, HEIGHT)).toBe(false);

    job.select(config, HEIGHT);
    expect(job.status).toBe("done");
    expect(job.result).not.toBeNull();
  }, 60_000);

  test("una búsqueda en curso para otras entradas sigue, pero no se muestra", async () => {
    // Arrange
    const job = new OptimizerJob();
    const config = annex();
    job.start(config, HEIGHT);

    // Act: se miran otras entradas mientras tanto
    job.select(config, { ...HEIGHT, objective: "length" });
    expect(job.status).toBe("idle");
    expect(job.progress).toBeNull();
    const start = Date.now();
    while (!job.isStored(config, HEIGHT) && Date.now() - start < 50_000) await new Promise(resolve => setTimeout(resolve, 20));

    // Assert: terminó y quedó guardada, sin mostrarse
    expect(job.status).toBe("idle");
    expect(job.result).toBeNull();
    job.select(config, HEIGHT);
    expect(job.status).toBe("done");
  }, 60_000);

  test("sin Worker, salir detiene la búsqueda", async () => {
    // Arrange: en Node no hay Worker.
    const job = new OptimizerJob();
    const config = annex();
    job.start(config, { ...HEIGHT, budget: 300 });

    // Act
    job.leave();
    await new Promise(resolve => setTimeout(resolve, 100));

    // Assert
    expect(job.status).toBe("idle");
    expect(job.result).toBeNull();
    expect(job.isStored(config, HEIGHT)).toBe(false);
  });

  test("recuerda las entradas del mismo diseño", () => {
    const job = new OptimizerJob();
    const config = annex();
    expect(job.inputs).toBeNull();

    job.remember(config, "height", ["initialHeight"], true);

    expect(job.inputs).toEqual({ design: designKey(config), objective: "height", variables: ["initialHeight"], annexRanges: true });
  });
});
