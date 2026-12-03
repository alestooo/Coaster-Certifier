import { describe, test, expect, afterEach } from "vitest";
import { OptimizerJob, optimizationKey, searchLabel, optimizationLine } from "../src/lib/optimizer.svelte.ts";
import { designKey } from "../src/lib/design-key.ts";
import { resolveConfig, findScenario, optimizeDesign } from "../src/physics/index.js";

/**
 * Un Worker de mentira con el protocolo de `optimization.worker.js`: corre el
 * generador de a un paso por tarea y avisa el progreso y el final.
 */
class FakeWorker {
  onmessage = null;
  onerror = null;
  #stopped = false;

  postMessage({ config, options }) {
    const search = optimizeDesign(config, options);
    const step = () => {
      if (this.#stopped) return;
      const next = search.next();
      this.onmessage?.({ data: next.done ? { type: "done", value: next.value } : { type: "progress", value: next.value } });
      if (!next.done) setTimeout(step, 0);
    };
    setTimeout(step, 0);
  }

  terminate() {
    this.#stopped = true;
  }
}

const nodeWorker = globalThis.Worker;
afterEach(() => {
  globalThis.Worker = nodeWorker;
});

/** Espera a que haya un resultado guardado para esas entradas. */
async function stored(job, config, options, timeoutMs = 50_000) {
  const start = Date.now();
  while (!job.isStored(config, options) && Date.now() - start < timeoutMs) await new Promise(resolve => setTimeout(resolve, 20));
}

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

  test("con Worker, una búsqueda en curso para otras entradas sigue, pero no se muestra", async () => {
    // Arrange
    globalThis.Worker = FakeWorker;
    const job = new OptimizerJob();
    const config = annex();
    job.start(config, HEIGHT);

    // Act: se miran otras entradas mientras tanto
    job.select(config, { ...HEIGHT, objective: "length" });
    expect(job.status).toBe("idle");
    expect(job.progress).toBeNull();
    await stored(job, config, HEIGHT);

    // Assert: terminó y quedó guardada, sin mostrarse
    expect(job.status).toBe("idle");
    expect(job.result).toBeNull();
    job.select(config, HEIGHT);
    expect(job.status).toBe("done");
  }, 60_000);

  test("sin Worker, mirar otras entradas detiene la búsqueda que nadie mira", async () => {
    // Arrange: en Node no hay Worker; la búsqueda gasta el hilo principal.
    const job = new OptimizerJob();
    const config = annex();
    job.start(config, { ...HEIGHT, budget: 300 });

    // Act
    job.select(config, { ...HEIGHT, objective: "length" });
    await new Promise(resolve => setTimeout(resolve, 200));
    job.select(config, HEIGHT);

    // Assert: no sigue ni quedó guardada
    expect(job.status).toBe("idle");
    expect(job.isStored(config, HEIGHT)).toBe(false);
  });

  test("con Worker, salir no detiene la búsqueda: queda guardada", async () => {
    // Arrange
    globalThis.Worker = FakeWorker;
    const job = new OptimizerJob();
    const config = annex();
    job.start(config, HEIGHT);

    // Act
    job.leave();
    await stored(job, config, HEIGHT);

    // Assert
    expect(job.isStored(config, HEIGHT)).toBe(true);
  }, 60_000);

  test("el resultado no depende del orden en que se eligieron los valores", async () => {
    // Arrange: la búsqueda por coordenadas recorre los valores en orden
    const config = annex();
    const options = { objective: "maxLoad", variables: ["loopHeight:1", "loopTopRadius:1", "initialHeight"], annexRanges: true, budget: 300 };
    const first = new OptimizerJob();
    const second = new OptimizerJob();

    // Act
    first.start(config, options);
    await settle(first);
    second.start(config, { ...options, variables: [...options.variables].reverse() });
    await settle(second);

    // Assert
    expect(first.status).toBe("done");
    expect(second.result.after).toBe(first.result.after);
    expect(designKey(second.result.config)).toBe(designKey(first.result.config));
  }, 90_000);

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

  test("recuerda las entradas de cada diseño", () => {
    const job = new OptimizerJob();
    const a = annex();
    const b = resolveConfig({ ...findScenario("certification").config, initialHeight: a.initialHeight + 1 });
    expect(job.inputsFor(a)).toBeNull();

    job.remember(a, "height", ["initialHeight", "brakingLength"], true);
    job.remember(b, "length", ["brakingLength"], false);

    expect(job.inputsFor(a)).toEqual({ design: designKey(a), objective: "height", variables: ["initialHeight", "brakingLength"], annexRanges: true });
    expect(job.inputsFor(b)).toEqual({ design: designKey(b), objective: "length", variables: ["brakingLength"], annexRanges: false });
  });
});

describe("El botón de búsqueda dice qué hay guardado", () => {
  test("sin resultado invita a buscar; con uno que aprueba, «Ya optimizado»; con uno que no, «Ya buscado»", async () => {
    const config = resolveConfig(findScenario("certification").config);
    const job = new OptimizerJob();
    expect(searchLabel(job.status, job.result)).toBe("Buscar una mejora");

    // Sin valores elegidos la búsqueda falla siempre (ok: false), sin simular.
    const options = { objective: "maxLoad", variables: [], annexRanges: false, budget: 10 };
    job.start(config, options);
    await stored(job, config, options);

    expect(job.status).toBe("done");
    expect(job.result?.ok).toBe(false);
    expect(searchLabel(job.status, job.result)).toBe("Ya buscado con estos valores");
    expect(searchLabel("done", { ...job.result, ok: true })).toBe("Ya optimizado con estos valores");
    job.stop();
  });
});

describe("La línea del resultado del optimizador", () => {
  const shown = value => `${value} m`;
  const result = { ok: true, before: 30, start: 30, after: 25, improved: true, improvement: -0.2, changes: [{ key: "initialHeight" }] };

  test("con H como objetivo y como cambio, solo el porcentaje: su fila ya dice antes → después", () => {
    expect(optimizationLine({ ...result, corrected: false }, "height", shown)).toBe("20,0 % mejor");
  });

  test("si primero se corrigió el diseño, el porcentaje es contra el corregido: la línea dice desde dónde", () => {
    const line = optimizationLine({ ...result, corrected: true, start: 31.25, improvement: -0.2 }, "height", shown);

    expect(line).toBe("Menor altura H (menos energía): 31.25 m → 25 m · 20,0 % mejor");
  });

  test("sin resultado aprobado no hay línea", () => {
    expect(optimizationLine({ ...result, ok: false, corrected: false }, "height", shown)).toBe("");
  });
});

