import { describe, test, expect } from "vitest";
import { needsReframe, previewBounds, refocusesOnSheet, sheetFitAction, clampCenter } from "../src/lib/view-fit.ts";
import { areaBounds } from "../src/lib/track-hit.ts";
import { buildTrack, resolveConfig } from "../src/physics/index.js";
import { fitBounds } from "../src/ui/renderer/camera.js";
import { liftPath } from "../src/ui/renderer/lift.js";

/** Cámara de 1000 × 600 px que muestra x ∈ [0, 100] m e y ∈ [0, 60] m (10 px/m, y hacia arriba). */
const camera = { width: 1000, height: 600, toX: x => x * 10, toY: y => 600 - y * 10 };

describe("Encuadre al soltar una manija", () => {
  test("needsReframe es falso si todo entra y verdadero si la pista se sale por la derecha", () => {
    // Arrange
    const inside = { minX: 5, maxX: 95, minY: 1, maxY: 50 };
    const pastRight = { ...inside, maxX: 104 };

    // Act / Assert
    expect(needsReframe(inside, camera)).toBe(false);
    expect(needsReframe(pastRight, camera)).toBe(true);
  });

  test("needsReframe respeta el margen: a menos de 8 px del borde ya pide reencuadrar", () => {
    expect(needsReframe({ minX: 0.5, maxX: 50, minY: 5, maxY: 20 }, camera)).toBe(true);
    expect(needsReframe({ minX: 10, maxX: 50, minY: 5, maxY: 59.5 }, camera)).toBe(true);
    expect(needsReframe({ minX: 0.5, maxX: 50, minY: 5, maxY: 20 }, camera, 0)).toBe(false);
  });
});

/** `outer` contiene a `inner` (con tolerancia de redondeo). */
function contains(outer, inner) {
  return outer.minX <= inner.minX + 1e-9 && outer.maxX >= inner.maxX - 1e-9 && outer.minY <= inner.minY + 1e-9 && outer.maxY >= inner.maxY - 1e-9;
}

describe("Encuadre de la vista previa", () => {
  /** Cámara de 1000 × 500 px a 10 px/m. */
  const short = { width: 1000, height: 500, toX: x => 10 * x, toY: y => 500 - 10 * y };
  const live = buildTrack(resolveConfig({ mapId: "reference" }));
  const ghost = buildTrack(resolveConfig({ mapId: "reference", loopHeight: 26, loopTopRadius: 5 }));

  test("con la hoja tapando abajo, un área visible arriba no pide reencuadre y una tapada sí", () => {
    const high = { minX: 10, maxX: 50, minY: 30, maxY: 40 };
    const low = { minX: 10, maxX: 50, minY: 2, maxY: 8 };

    expect(needsReframe(high, short, 8, 200)).toBe(false);
    expect(needsReframe(low, short, 8, 200)).toBe(true);
    expect(needsReframe(low, short)).toBe(false);
  });

  test("la vista previa encuadra el problema en la pista y en la corregida", () => {
    const bounds = previewBounds(live, ghost, "loop");

    expect(contains(bounds, areaBounds(live, "loop"))).toBe(true);
    expect(contains(bounds, areaBounds(ghost, "loop"))).toBe(true);
  });

  test("sin fantasma es el área; sin área, las dos pistas enteras; sin nada, null", () => {
    expect(previewBounds(live, null, "loop")).toEqual(areaBounds(live, "loop"));

    const both = previewBounds(live, ghost, null);
    expect(contains(both, fitBounds(live, liftPath(live)))).toBe(true);
    expect(contains(both, fitBounds(ghost, liftPath(ghost)))).toBe(true);

    expect(previewBounds(live, null, null)).toBeNull();
  });
});

describe("Encuadre por la hoja del teléfono (pendiente 89)", () => {
  test("si la hoja cambia de alto en pleno arrastre de una manija, no se vuelve a encuadrar la selección", () => {
    expect(refocusesOnSheet({ zoomedForSelection: true, hasSelection: true, dragging: true })).toBe(false);
  });

  test("sin arrastre, una selección enfocada se vuelve a encuadrar por encima de la hoja", () => {
    expect(refocusesOnSheet({ zoomedForSelection: true, hasSelection: true, dragging: false })).toBe(true);
    expect(refocusesOnSheet({ zoomedForSelection: false, hasSelection: true, dragging: false })).toBe(false);
    expect(refocusesOnSheet({ zoomedForSelection: true, hasSelection: false, dragging: false })).toBe(false);
  });
});

describe("Sin selección, la vista completa se encuadra por encima de la hoja (pendientes 150 y 280)", () => {
  const base = { covered: 300, wholeView: true, framedForSheet: false, focused: false, dragging: false };

  test("con la vista completa, una hoja que aparece la encuadra por encima", () => {
    expect(sheetFitAction(base)).toBe("frame");
  });

  test("si la hoja cambia de alto, lo encuadrado para ella se vuelve a encuadrar", () => {
    expect(sheetFitAction({ ...base, wholeView: false, framedForSheet: true })).toBe("frame");
  });

  test("al cerrarse la hoja, lo encuadrado para ella vuelve a la vista completa", () => {
    expect(sheetFitAction({ ...base, covered: 0, wholeView: false, framedForSheet: true })).toBe("restore");
    expect(sheetFitAction({ ...base, covered: 0 })).toBe(null);
  });

  test("si la persona movió la vista, la hoja no la toca", () => {
    expect(sheetFitAction({ ...base, wholeView: false })).toBe(null);
    expect(sheetFitAction({ ...base, covered: 0, wholeView: false })).toBe(null);
  });

  test("una selección o un problema enfocados, o un arrastre en curso, mandan ellos", () => {
    expect(sheetFitAction({ ...base, focused: true })).toBe(null);
    expect(sheetFitAction({ ...base, dragging: true })).toBe(null);
  });
});

describe("El centro de la vista no se va del trazado", () => {
  const bounds = { minX: 0, maxX: 100, minY: -5, maxY: 40 };

  test("un centro fuera del trazado vuelve al borde más cercano", () => {
    expect(clampCenter({ mode: "fit", zoom: 2, centerX: 130, centerY: -20 }, bounds)).toEqual({ mode: "fit", zoom: 2, centerX: 100, centerY: -5 });
  });

  test("un centro dentro, el encuadre completo y el seguimiento quedan como están", () => {
    const inside = { mode: "fit", zoom: 2, centerX: 50, centerY: 10 };
    const whole = { mode: "fit", zoom: 1 };
    const follow = { mode: "follow", zoom: 1.6 };

    expect(clampCenter(inside, bounds)).toEqual(inside);
    expect(clampCenter(whole, bounds)).toBe(whole);
    expect(clampCenter(follow, bounds)).toBe(follow);
  });
});
