import { describe, test, expect } from "vitest";
import { SceneRequests, sceneFailureNote } from "../src/lib/tour-scenes.ts";

/** Una escena que termina cuando se la suelta. */
function deferred() {
  let release;
  const promise = new Promise(resolve => (release = resolve));
  return { promise, release: () => release() };
}

describe("Las escenas del recorrido (pendiente 271)", () => {
  test("una escena que termina después de cerrar el recorrido no mide ni mueve el foco", async () => {
    // Arrange
    const scenes = new SceneRequests();
    const scene = deferred();
    let readies = 0;

    // Act
    const running = scenes.run(() => scene.promise, () => readies++, () => {});
    scenes.cancel();
    scene.release();
    await running;

    // Assert
    expect(readies).toBe(0);
  });

  test("un paso nuevo descarta la escena del anterior", async () => {
    const scenes = new SceneRequests();
    const slow = deferred();
    const shown = [];

    const first = scenes.run(() => slow.promise, () => shown.push("primero"), () => {});
    const second = scenes.run(() => Promise.resolve(), () => shown.push("segundo"), () => {});
    slow.release();
    await Promise.all([first, second]);

    expect(shown).toEqual(["segundo"]);
  });

  test("si la escena falla, se avisa con el error y el paso se muestra igual", async () => {
    const scenes = new SceneRequests();
    const problem = new Error("sin red");
    const failures = [];
    let readies = 0;

    await scenes.run(() => Promise.reject(problem), () => readies++, error => failures.push(error));

    expect(failures).toEqual([problem]);
    expect(readies).toBe(1);
  });

  test("lo que se pide al terminar sabe si sigue vigente (p. ej. después de esperar un cuadro)", async () => {
    const scenes = new SceneRequests();
    let stillCurrent = null;

    await scenes.run(() => Promise.resolve(), isCurrent => {
      scenes.cancel();
      stillCurrent = isCurrent();
    }, () => {});

    expect(stillCurrent).toBe(false);
  });
});

describe("Aviso de una escena que no se armó (revisión final)", () => {
  test("la tarjeta nombra el paso y dice cómo seguir", () => {
    const note = sceneFailureNote("Gráficas");

    expect(note).toContain("«Gráficas»");
    expect(note).toMatch(/Siguiente/);
    expect(note).toMatch(/Ayuda/);
  });
});
