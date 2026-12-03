import { describe, test, expect, beforeEach, afterEach, vi } from "vitest";
import { LiveAudit } from "../src/lib/live-audit.svelte.ts";
import { designKey } from "../src/lib/design-key.ts";
import { sampleHistory } from "../src/lib/sampling.ts";
import { resolveConfig, findScenario, runSimulation } from "../src/physics/index.js";

/** Un Worker que responde a mano; recuerda cada instancia creada. */
class ManualWorker {
  static created = [];
  onmessage = null;
  onerror = null;
  posted = [];
  terminated = false;

  constructor() {
    ManualWorker.created.push(this);
  }

  postMessage(message) {
    this.posted.push(message);
  }

  terminate() {
    this.terminated = true;
  }

  /** Responde el pedido `index` con la simulación real de su configuración. */
  answer(index = this.posted.length - 1) {
    const { id, config } = this.posted[index];
    const run = runSimulation(config);
    this.onmessage?.({ data: { id, ok: true, verdict: run.verdict, final: run.final, history: sampleHistory(run.history) } });
  }
}

function design(extra = 0) {
  const base = findScenario("certification").config;
  return resolveConfig({ ...base, initialHeight: resolveConfig(base).initialHeight + extra });
}

const nodeWorker = globalThis.Worker;

describe("LiveAudit con Worker (pendiente 285)", () => {
  let audit;

  beforeEach(() => {
    ManualWorker.created = [];
    globalThis.Worker = ManualWorker;
    audit = new LiveAudit();
  });

  afterEach(() => {
    audit.destroy();
    globalThis.Worker = nodeWorker;
    vi.useRealTimers();
  });

  test("una respuesta tardía de otro diseño se guarda pero no pisa el pedido después", () => {
    // Arrange
    const worker = ManualWorker.created[0];
    const a = design(0);
    const b = design(1);

    // Act: B llega mientras A se simula; A responde tarde
    audit.request(a);
    audit.request(b);
    worker.answer(0);

    // Assert: A no se muestra; B salió al Worker y su respuesta sí
    expect(audit.status).toBe("working");
    expect(audit.result).toBeNull();
    expect(worker.posted).toHaveLength(2);
    worker.answer(1);
    expect(audit.result.key).toBe(designKey(b));

    // A quedó en la caché: volver a él no simula
    audit.request(a);
    expect(audit.status).toBe("ready");
    expect(audit.result.key).toBe(designKey(a));
    expect(worker.posted).toHaveLength(2);
  });

  test("el vigilante abandona una simulación que no responde, reemplaza el Worker y avisa", () => {
    vi.useFakeTimers();
    audit.destroy();
    ManualWorker.created = [];
    audit = new LiveAudit();
    const first = ManualWorker.created[0];

    audit.request(design(0));
    vi.advanceTimersByTime(15_000);

    expect(audit.status).toBe("error");
    expect(audit.error).toMatch(/tardó demasiado/);
    expect(first.terminated).toBe(true);
    expect(ManualWorker.created).toHaveLength(2);

    // La respuesta del Worker abandonado ya no cuenta
    first.answer(0);
    expect(audit.status).toBe("error");
  });

  test("si el Worker no carga, la auditoría en curso se hace en el hilo principal", () => {
    const worker = ManualWorker.created[0];
    const a = design(0);

    audit.request(a);
    worker.onerror?.(new Event("error"));

    expect(worker.terminated).toBe(true);
    expect(audit.status).toBe("ready");
    expect(audit.result.key).toBe(designKey(a));
  });

  test("lo que ya se está simulando no se vuelve a mandar al Worker", () => {
    const worker = ManualWorker.created[0];
    const a = design(0);

    audit.request(a);
    audit.request(design(1));
    audit.request(a);
    worker.answer(0);

    expect(worker.posted).toHaveLength(1);
    expect(audit.status).toBe("ready");
    expect(audit.result.key).toBe(designKey(a));
  });
});
