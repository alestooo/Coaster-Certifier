import { describe, test, expect } from "vitest";
import { buildTrack, resolveConfig } from "../src/physics/index.js";
import { findScenario } from "../src/physics/scenarios.js";
import { createCamera } from "../src/ui/renderer/camera.js";
import { cartPoses, DESIGN_PX_PER_METRE, CART } from "../src/ui/renderer/train.js";
import { CAR_LENGTH_M, CAR_BOGIE_SPACING_M, CAR_HINGE_OFFSET_M, CAR_ROOF_LENGTH_M, CAR_BODY_TOP_M, CAR_BODY_BOTTOM_M, couplingLength } from "../src/physics/index.js";
import { HEAD, TORSO } from "../src/ui/renderer/passenger-geometry.js";

/** Distancia entre centros de carros consecutivos: largo + unión (m). */
const CAR_PITCH_M = 3.25;

const config = resolveConfig(findScenario("certification").config);
const track = buildTrack(config);
/** Tren sobre la recta final (vía recta: la cuerda entre carros es exacta). */
const state = { distance: track.brakeStart - 1, position: { x: 0, y: 0 }, time: 0 };

describe("Tren a escala real", () => {
  test.each([
    ["encuadre", 1440, 900, { mode: "fit", zoom: 1 }],
    ["zoom 8×", 1440, 900, { mode: "fit", zoom: 8 }],
    ["teléfono", 390, 520, { mode: "fit", zoom: 1 }]
  ])("el tren se dibuja a escala real en toda vista (%s)", (_, width, height, view) => {
    const camera = createCamera(width, height, { track, state, camera: view });
    const carts = cartPoses(camera, track, state, 4, CAR_PITCH_M);

    for (let index = 1; index < carts.length; index++) {
      const gap = Math.hypot(carts[index].x - carts[index - 1].x, carts[index].y - carts[index - 1].y);
      expect(gap).toBeCloseTo(CAR_PITCH_M * camera.scale, 0);
      expect(Math.abs(gap - CAR_PITCH_M * camera.scale)).toBeLessThan(0.5);
    }
    expect(camera).not.toHaveProperty("trainScale");
  });

  test("el dibujo usa la separación de la configuración", () => {
    const camera = createCamera(1440, 900, { track, state, camera: { mode: "fit", zoom: 4 } });
    const [first, second] = cartPoses(camera, track, state, 2, 4);

    expect(Math.hypot(second.x - first.x, second.y - first.y) / camera.scale).toBeCloseTo(4, 6);
  });

  test("las barras dibujadas miden lo mismo en todo el recorrido", () => {
    const camera = createCamera(1440, 900, { track, state, camera: { mode: "fit", zoom: 4 } });
    const bar = couplingLength({ carSpacing: CAR_PITCH_M });

    for (let lead = 0; lead <= track.totalLength; lead += 2) {
      const carts = cartPoses(camera, track, { ...state, distance: lead }, 6, CAR_PITCH_M);
      for (let index = 1; index < carts.length; index++) {
        const length = Math.hypot(carts[index].frontHinge.x - carts[index - 1].rearHinge.x, carts[index].frontHinge.y - carts[index - 1].rearHinge.y);
        expect(Math.abs(length / camera.scale - bar), `s = ${lead}, barra ${index}`).toBeLessThan(0.001);
      }
    }
  });

  test("el carro dibujado mide lo mismo que el de la librería", () => {
    expect((CART.halfLength * 2) / DESIGN_PX_PER_METRE).toBeCloseTo(CAR_LENGTH_M, 9);
    expect((CART.bogieOffset * 2) / DESIGN_PX_PER_METRE).toBeCloseTo(CAR_BOGIE_SPACING_M, 9);
    expect((CART.halfLength - 2) / DESIGN_PX_PER_METRE).toBeCloseTo(CAR_HINGE_OFFSET_M, 9);
    expect((CART.roofHalfLength * 2) / DESIGN_PX_PER_METRE).toBeCloseTo(CAR_ROOF_LENGTH_M, 9);
    expect(-CART.bodyTop / DESIGN_PX_PER_METRE).toBeCloseTo(CAR_BODY_TOP_M, 9);
    expect(-CART.bodyBottom / DESIGN_PX_PER_METRE).toBeCloseTo(CAR_BODY_BOTTOM_M, 9);
  });

  test("el pasajero tiene proporciones humanas", () => {
    const headDiameter = (2 * HEAD.radius) / DESIGN_PX_PER_METRE;
    const crown = HEAD.y - HEAD.radius;
    const seatedHeight = (TORSO.bottom - crown) / DESIGN_PX_PER_METRE;

    expect(headDiameter).toBeGreaterThanOrEqual(0.2);
    expect(headDiameter).toBeLessThanOrEqual(0.26);
    expect(seatedHeight).toBeGreaterThanOrEqual(0.8);
    expect(seatedHeight).toBeLessThanOrEqual(1);
    expect(-crown / DESIGN_PX_PER_METRE).toBeLessThanOrEqual(1.4);
  });
});
