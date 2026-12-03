import { describe, test, expect } from "vitest";
import { startGeneratorJob } from "../src/lib/generator-job.ts";

/** Un Worker que responde a mano. */
class ManualWorker {
  onmessage = null;
  onerror = null;
  posted = [];
  terminated = false;

  postMessage(message) {
    this.posted.push(message);
  }

  terminate() {
    this.terminated = true;
  }

  send(data) {
    this.onmessage?.({ data });
  }
}

function* countTo(limit) {
  for (let value = 1; value < limit; value++) yield value;
  return limit;
}

/** Arranca un trabajo y junta lo que avisa. */
function start(createWorker, limit = 3) {
  const seen = { progress: [], done: [], errors: [] };
  const job = startGeneratorJob({
    createWorker,
    message: { limit },
    createGenerator: () => countTo(limit),
    onProgress: value => seen.progress.push(value),
    onDone: value => seen.done.push(value),
    onError: message => seen.errors.push(message)
  });
  return { job, seen };
}

const turn = () => new Promise(resolve => setTimeout(resolve, 0));

async function until(condition) {
  for (let tries = 0; tries < 50 && !condition(); tries++) await turn();
}

describe("Un trabajo en un Worker (pendiente 285)", () => {
  test("corre en el Worker hasta que termina y pasa sus avisos", () => {
    // Arrange
    const worker = new ManualWorker();
    const { job, seen } = start(() => worker);

    // Act + Assert
    expect(worker.posted).toEqual([{ limit: 3 }]);
    expect(job.inWorker()).toBe(true);
    worker.send({ type: "progress", value: 1 });
    worker.send({ type: "done", value: 3 });
    expect(seen).toEqual({ progress: [1], done: [3], errors: [] });
    expect(job.inWorker()).toBe(false);
    expect(worker.terminated).toBe(true);
  });

  test("si el Worker no carga, a mitad del trabajo pasa al hilo principal y termina ahí", async () => {
    const worker = new ManualWorker();
    const { job, seen } = start(() => worker);
    expect(job.inWorker()).toBe(true);

    worker.onerror?.(new Event("error"));
    expect(job.inWorker()).toBe(false);
    await until(() => seen.done.length > 0);

    expect(seen.done).toEqual([3]);
    expect(seen.progress).toEqual([1, 2]);
    expect(worker.terminated).toBe(true);
  });

  test("si crear el Worker lanza, corre en el hilo principal desde el principio", async () => {
    const { job, seen } = start(() => {
      throw new Error("sin Worker");
    });

    expect(job.inWorker()).toBe(false);
    await until(() => seen.done.length > 0);
    expect(seen.done).toEqual([3]);
  });

  test("un error del Worker termina con su mensaje y sin Worker", () => {
    const worker = new ManualWorker();
    const { job, seen } = start(() => worker);

    worker.send({ type: "error", message: "se rompió" });

    expect(seen.errors).toEqual(["se rompió"]);
    expect(job.inWorker()).toBe(false);
  });

  test("detenido, no avisa nada aunque el Worker siga respondiendo", () => {
    const worker = new ManualWorker();
    const { job, seen } = start(() => worker);

    job.stop();
    worker.send({ type: "done", value: 3 });
    worker.onerror?.(new Event("error"));

    expect(seen).toEqual({ progress: [], done: [], errors: [] });
    expect(worker.terminated).toBe(true);
    expect(job.inWorker()).toBe(false);
  });
});
