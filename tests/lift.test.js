import { describe, test, expect } from "vitest";
import { buildTrack, resolveConfig } from "../src/physics/index.js";
import { geometryAt } from "../src/physics/track/geometry.js";
import { findScenario } from "../src/physics/scenarios.js";
import { liftPath, pointOnLift, liftHeightAt, liftLength } from "../src/ui/renderer/lift.js";
import { buildLift, liftGeometryAt, LIFT_LEAD_IN_M, LIFT_MIN_CREST_RADIUS_M } from "../src/physics/index.js";

/** Lo que la cima convexa sobresale de A (las subidas de los ejemplos bajan en A). */
const crestRise = lift => lift.crestRadius * (1 - Math.cos(lift.dropAngle));
import { createCamera } from "../src/ui/renderer/camera.js";
import { cartPoses } from "../src/ui/renderer/train.js";
import { MAPS } from "../src/game/maps.ts";


const TRACKS = [
  ...MAPS.filter(map => map.available).map(map => [map.name, map.template]),
  ["Escenario del anexo", findScenario("certification").config]
].map(([name, input]) => [name, buildTrack(resolveConfig(input))]);

/** Distancia de un punto a la polilínea (m). */
function distanceToPolyline(points, point) {
  let best = Infinity;
  for (let index = 1; index < points.length; index++) {
    const a = points[index - 1];
    const b = points[index];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const t = Math.max(0, Math.min(1, ((point.x - a.x) * dx + (point.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
    best = Math.min(best, Math.hypot(a.x + dx * t - point.x, a.y + dy * t - point.y));
  }
  return best;
}

describe("Subida única hasta A", () => {
  test.each(TRACKS)("la subida termina en A y solo la cima de 8 m o más sobresale de A (%s)", (_, track) => {
    const path = liftPath(track);
    const a = geometryAt(track, 0);
    const last = path.points.at(-1);

    expect(last.x).toBeCloseTo(a.x, 9);
    expect(last.y).toBeCloseTo(a.y, 9);
    expect(path.crest.x).toBeCloseTo(last.x, 9);
    expect(path.crest.y).toBeCloseTo(last.y, 9);
    expect(path.geometry.crestRadius).toBeGreaterThanOrEqual(LIFT_MIN_CREST_RADIUS_M - 1e-9);
    expect(Math.max(...path.points.map(point => point.y))).toBeLessThanOrEqual(a.y + crestRise(path.geometry) + 1e-9);
    expect(path.points[0].y).toBe(0);
    expect(path.base).toEqual(path.points[0]);
  });

  test.each(TRACKS)("el dibujo de la subida es la subida de la física (%s)", (_, track) => {
    const path = liftPath(track);
    const lift = buildLift(track);

    expect(path.geometry).toBe(lift);
    expect(path.chain).toBe(lift.kind === "chain");
    for (let behind = 0; behind <= lift.length + 3; behind += 0.37) {
      const drawn = pointOnLift(path, behind);
      const physical = liftGeometryAt(lift, behind);
      expect(drawn).toEqual(physical);
      if (behind <= lift.length) expect(distanceToPolyline(path.points, physical), `a ${behind.toFixed(2)} m de A`).toBeLessThan(0.001);
    }
    expect(liftLength(path)).toBe(lift.length);
  });

  test("los carros detrás de A quedan sobre la subida", () => {
    const track = TRACKS[0][1];
    const path = liftPath(track);

    for (let car = 1; car < 4; car++) {
      const point = pointOnLift(path, car * 3.25);
      expect(distanceToPolyline(path.points, point), `carro ${car}`).toBeLessThan(0.05);
    }
  });

  test.each([
    ["escritorio, anexo", 1440, 900, TRACKS[0][1]],
    ["teléfono, anexo", 390, 520, TRACKS[0][1]],
    ["escritorio, H = 2 m", 1440, 900, buildTrack(resolveConfig({ mapId: "slope", initialHeight: 2, trackWidth: 60 }))],
    ["teléfono, H = 2 m", 390, 520, buildTrack(resolveConfig({ mapId: "slope", initialHeight: 2, trackWidth: 60 }))]
  ])("con el tren saliendo de A, los ejes de los 6 carros apoyan en la subida dibujada (%s)", (_, width, height, track) => {
    const state = { distance: 2, position: geometryAt(track, 2), time: 0 };
    const camera = createCamera(width, height, { track, state, camera: { mode: "fit", zoom: 1 } });
    const carts = cartPoses(camera, track, state, 6, 3.25);

    for (const [index, cart] of carts.entries()) {
      for (const axle of [cart.front, cart.rear]) {
        const point = { x: camera.fromX(axle.x), y: camera.fromY(axle.y) };
        const rail = axle.distance < 0 ? distanceToPolyline(camera.lift.points, point) : Math.hypot(point.x - geometryAt(track, axle.distance).x, point.y - geometryAt(track, axle.distance).y);
        expect(rail, `carro ${index + 1}, eje en s = ${axle.distance.toFixed(2)}`).toBeLessThan(0.01);
      }
    }
  });

  test("antes del pie de la subida hay un tramo de embarque a nivel de la vía para todo el tren", () => {
    const path = liftPath(TRACKS[0][1]);

    expect(path.foot.y).toBe(0);
    expect(path.foot.x - path.base.x).toBe(LIFT_LEAD_IN_M);
    expect(LIFT_LEAD_IN_M).toBeGreaterThanOrEqual(13);
    for (const point of path.points.filter(candidate => candidate.x <= path.foot.x)) expect(point.y).toBe(0);
  });

  test("pointOnLift parte de A con la dirección de la subida y sigue por el suelo más allá de la base", () => {
    const path = liftPath(TRACKS[0][1]);
    const atA = pointOnLift(path, 0);
    const beyond = pointOnLift(path, liftLength(path) + 5);

    expect(atA.x).toBeCloseTo(path.crest.x, 9);
    expect(atA.y).toBeCloseTo(path.crest.y, 9);
    expect(beyond).toMatchObject({ y: 0, angle: 0 });
    expect(beyond.x).toBeCloseTo(path.base.x - 5, 6);
  });

  test("liftHeightAt sigue a la subida y es 0 fuera de ella", () => {
    const path = liftPath(TRACKS[0][1]);
    const middle = (path.base.x + path.crest.x) / 2;

    expect(liftHeightAt(path, path.base.x - 1)).toBe(0);
    expect(liftHeightAt(path, path.crest.x)).toBeCloseTo(path.crest.y, 6);
    expect(liftHeightAt(path, middle)).toBeGreaterThan(0);
    expect(liftHeightAt(path, middle)).toBeLessThan(path.crest.y + crestRise(path.geometry));
  });
});
