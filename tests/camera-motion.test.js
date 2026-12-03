import { describe, test, expect } from "vitest";
import { CameraMotion, FIT_VIEW, CAMERA_ANIMATION_MS } from "../src/lib/camera-motion.svelte.ts";

const FROM = { zoom: 1, centerX: 0, centerY: 0 };
const TARGET = { mode: "fit", zoom: 2, centerX: 10, centerY: 4 };
const poseOfTarget = view => ({ zoom: view.zoom, centerX: view.centerX ?? 0, centerY: view.centerY ?? 0 });

describe("Cámara del lienzo: guardar y volver a una vista (revisión final)", () => {
  test("volver a una vista guardada conserva que venía del encuadre completo", () => {
    // Arrange
    const motion = new CameraMotion();
    motion.view = { mode: "fit", zoom: 1.5, centerX: 3, centerY: 4 };
    motion.keptFromFit = true;
    const snapshot = motion.snapshot();

    // Act
    motion.keptFromFit = false;
    motion.view = FIT_VIEW;
    motion.restore(snapshot);

    // Assert
    expect(motion.keptFromFit).toBe(true);
    expect(motion.view).toEqual({ mode: "fit", zoom: 1.5, centerX: 3, centerY: 4 });
  });

  test("durante una animación, la vista guardada es su destino y volver la corta", () => {
    const motion = new CameraMotion();
    motion.animateTo(TARGET, FROM, 0);

    const snapshot = motion.snapshot();
    motion.restore({ ...snapshot, view: FIT_VIEW });

    expect(snapshot.view).toBe(TARGET);
    expect(motion.animating).toBe(false);
    expect(motion.view).toBe(FIT_VIEW);
  });
});

describe("Cámara del lienzo: animación", () => {
  test("animar hacia una vista deja de contar como vista conservada", () => {
    const motion = new CameraMotion();
    motion.keptFromFit = true;

    motion.animateTo(TARGET, FROM, 0);

    expect(motion.keptFromFit).toBe(false);
    expect(motion.animating).toBe(true);
  });

  test("con movimiento reducido, salta al destino sin animar", () => {
    const motion = new CameraMotion(true);

    motion.animateTo(TARGET, FROM, 0);

    expect(motion.view).toBe(TARGET);
    expect(motion.animating).toBe(false);
  });

  test("a mitad de camino la pose está entre las dos; al cumplirse el tiempo llega al destino", () => {
    const motion = new CameraMotion();
    motion.animateTo(TARGET, FROM, 0);

    motion.step(CAMERA_ANIMATION_MS / 2, poseOfTarget);
    const halfway = motion.view;
    motion.step(CAMERA_ANIMATION_MS, poseOfTarget);

    expect(halfway.zoom).toBeGreaterThan(1);
    expect(halfway.zoom).toBeLessThan(2);
    expect(halfway.centerX).toBeGreaterThan(0);
    expect(halfway.centerX).toBeLessThan(10);
    expect(motion.view).toBe(TARGET);
    expect(motion.animating).toBe(false);
  });
});
