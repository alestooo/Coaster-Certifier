import { describe, test, expect, beforeEach, afterEach } from "vitest";
import { LiveAudit, AUDIT_CACHE_SIZE } from "../src/lib/live-audit.svelte.ts";
import { designKey } from "../src/lib/design-key.ts";
import { resolveConfig, findScenario } from "../src/physics/index.js";

/** El anexo con otra altura inicial: un diseño distinto por cada `extra`. */
function design(extra = 0) {
  const base = findScenario("certification").config;
  return resolveConfig({ ...base, initialHeight: resolveConfig(base).initialHeight + extra });
}

/** Sin Worker (Node), cada auditoría se simula en una microtarea: se espera a que no quede ninguna en curso. */
async function settle(audit) {
  for (let turn = 0; turn < 50 && audit.status === "working"; turn++) {
    await new Promise(resolve => setTimeout(resolve, 0));
  }
}

describe("LiveAudit recuerda los diseños auditados", () => {
  let audit;

  beforeEach(() => {
    audit = new LiveAudit();
  });

  afterEach(() => {
    audit.destroy();
  });

  test("volver a un diseño ya auditado lo muestra al instante, sin simular", async () => {
    // Arrange
    const a = design(0);
    const b = design(1);
    audit.request(a);
    await settle(audit);
    audit.request(b);
    await settle(audit);

    // Act
    audit.request(a);

    // Assert: en el mismo tick, sin esperar una simulación
    expect(audit.status).toBe("ready");
    expect(audit.result.key).toBe(designKey(a));
  });

  test("una auditoría que llega tarde no pisa el diseño que se pidió después", async () => {
    // Arrange
    const a = design(0);
    const b = design(1);
    audit.request(a);
    await settle(audit);

    // Act: B queda en curso y enseguida se vuelve a A, que está en la caché
    audit.request(b);
    expect(audit.status).toBe("working");
    audit.request(a);
    await new Promise(resolve => setTimeout(resolve, 0));
    await settle(audit);

    // Assert
    expect(audit.status).toBe("ready");
    expect(audit.result.key).toBe(designKey(a));
    audit.request(b);
    expect(audit.status).toBe("ready");
    expect(audit.result.key).toBe(designKey(b));
  });

  test("el mismo diseño con las claves en otro orden se reconoce", async () => {
    // Arrange
    const a = design(0);
    audit.request(a);
    await settle(audit);
    audit.request(design(1));
    await settle(audit);
    const reordered = Object.fromEntries(Object.entries(a).reverse());

    // Act
    audit.request(reordered);

    // Assert
    expect(audit.status).toBe("ready");
    expect(audit.result.key).toBe(designKey(a));
  });

  test(`recuerda los últimos ${AUDIT_CACHE_SIZE}`, async () => {
    // Arrange: uno más que la capacidad
    expect(AUDIT_CACHE_SIZE).toBe(12);
    for (let index = 0; index <= AUDIT_CACHE_SIZE; index++) {
      audit.request(design(index));
      await settle(audit);
    }

    // Act + Assert: el último sigue; el primero se olvidó y vuelve a simular
    audit.request(design(AUDIT_CACHE_SIZE));
    expect(audit.status).toBe("ready");
    audit.request(design(1));
    expect(audit.status).toBe("ready");
    audit.request(design(0));
    expect(audit.status).toBe("working");
    await settle(audit);
    expect(audit.result.key).toBe(designKey(design(0)));
  });
});
