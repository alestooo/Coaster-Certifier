import { describe, test, expect } from "vitest";
import {
  buildTrack,
  resolveConfig,
  geometryAt,
  buildLift,
  createLift,
  liftGeometryAt,
  railGeometryAt,
  liftPolyline,
  liftHeightAt,
  DEFAULT_LIFT,
  LIFT_LEAD_IN_M,
  LIFT_MAX_CREST_RISE_M,
  LIFT_MIN_CREST_RADIUS_M,
  LIFT_MAX_CREST_RADIUS_M
} from "../src/physics/index.js";
import { findScenario } from "../src/physics/scenarios.js";
import { MAPS } from "../src/game/maps.ts";

const TRACKS = [
  ...MAPS.filter(map => map.available).map(map => [map.name, map.template]),
  ["Escenario del anexo", findScenario("certification").config],
  ["Tres loops", findScenario("three-loops").config]
].map(([name, input]) => [name, buildTrack(resolveConfig(input))]);

const STEP_M = 0.01;
const degrees = value => (value * Math.PI) / 180;

/** Lo que la cima convexa sobresale de A: desde A, la vía sube hasta la horizontal con el radio de la cima. */
const crestRise = lift => (lift.dropAngle < 0 && lift.dropAngle < lift.rampAngle ? lift.crestRadius * (1 - Math.cos(lift.dropAngle)) : 0);

/** Muestras de la subida cada `STEP_M` desde A hasta `extra` metros más allá de la base. */
function samples(lift, extra = 5) {
  const count = Math.ceil((lift.length + extra) / STEP_M);
  return Array.from({ length: count + 1 }, (_, index) => liftGeometryAt(lift, index * STEP_M));
}

describe("Subida única: geometría", () => {
  test.each(TRACKS)("la subida llega a A con la tangente de la vía y sin quiebres (%s)", (_, track) => {
    const lift = buildLift(track);
    const a = geometryAt(track, 0);
    const atA = liftGeometryAt(lift, 0);

    expect(atA.x).toBeCloseTo(a.x, 9);
    expect(atA.y).toBeCloseTo(a.y, 9);
    expect(atA.angle).toBeCloseTo(a.angle, 9);

    const points = samples(lift);
    points.slice(1).forEach((point, index) => {
      const previous = points[index];
      const step = Math.hypot(point.x - previous.x, point.y - previous.y);
      const turn = Math.abs(point.angle - previous.angle);
      const bend = Math.max(Math.abs(point.curvature), Math.abs(previous.curvature));

      expect(step, `paso ${index}`).toBeCloseTo(STEP_M, 6);
      expect(turn, `giro ${index}`).toBeLessThanOrEqual(bend * STEP_M + 1e-9);
    });
  });

  test.each(TRACKS)("la cima tiene al menos 8 m de radio, sobresale de A lo que pide ese radio y nada baja del suelo (%s)", (_, track) => {
    const lift = buildLift(track);
    const heights = samples(lift).map(point => point.y);

    expect(lift.crestRadius).toBeGreaterThanOrEqual(LIFT_MIN_CREST_RADIUS_M - 1e-9);
    expect(Math.max(...heights)).toBeLessThanOrEqual(lift.crest.y + crestRise(lift) + 1e-9);
    expect(Math.max(...heights)).toBeGreaterThan(lift.crest.y + crestRise(lift) - 1e-3);
    expect(Math.min(...heights)).toBeGreaterThanOrEqual(-1e-9);
  });

  test("en el anexo, la cima tiene el radio mínimo de 8 m y sobresale 0,51 m de A", () => {
    const lift = buildLift(TRACKS.find(([name]) => name === "Escenario del anexo")[1]);

    expect(lift.crestRadius).toBeCloseTo(LIFT_MIN_CREST_RADIUS_M, 9);
    expect(crestRise(lift)).toBeCloseTo(0.51, 2);
  });

  test.each([
    ["caída de −10°", -10, LIFT_MAX_CREST_RISE_M / (1 - Math.cos(degrees(10)))],
    ["caída de −2°", -2, LIFT_MAX_CREST_RADIUS_M]
  ])("con una caída suave, la cima es la más amplia que no sobresale más de 0,3 m, hasta 50 m (%s)", (_, angle, radius) => {
    const lift = createLift({ crest: { x: 0, y: 20 }, dropAngle: degrees(angle), lift: DEFAULT_LIFT });

    expect(lift.crestRadius).toBeCloseTo(radius, 9);
    expect(lift.crestRadius).toBeGreaterThan(LIFT_MIN_CREST_RADIUS_M);
  });

  test.each([
    ["caída de −34°", -34],
    ["caída de −45°", -45],
    ["caída de −80°", -80]
  ])("con una caída empinada, la cima no baja de 8 m aunque sobresalga más de 0,3 m (%s)", (_, angle) => {
    const lift = createLift({ crest: { x: 0, y: 20 }, dropAngle: degrees(angle), lift: DEFAULT_LIFT });

    expect(lift.crestRadius).toBeCloseTo(LIFT_MIN_CREST_RADIUS_M, 9);
    expect(crestRise(lift)).toBeGreaterThan(LIFT_MAX_CREST_RISE_M);
  });

  test("el empalme de la cima es convexo y el del pie cóncavo", () => {
    const lift = buildLift(TRACKS[0][1]);
    const footMiddle = lift.length - LIFT_LEAD_IN_M - (lift.footRadius * lift.rampAngle) / 2;

    expect(liftGeometryAt(lift, 1e-6).curvature).toBeCloseTo(-1 / lift.crestRadius, 9);
    expect(liftGeometryAt(lift, footMiddle).curvature).toBeCloseTo(1 / lift.footRadius, 9);
    expect(liftGeometryAt(lift, footMiddle).section).toBe("Subida");
    expect(liftGeometryAt(lift, footMiddle).kind).toBe("lift");
  });

  test.each([
    ["A a 1,5 m", { x: 0, y: 1.5 }, degrees(-20)],
    ["caída de −60°", { x: 0, y: 20 }, degrees(-60)],
    ["A en el suelo", { x: 0, y: 0 }, degrees(-20)]
  ])("con A baja o caída empinada, los empalmes se achican y nada baja del suelo (%s)", (_, crest, dropAngle) => {
    const lift = createLift({ crest, dropAngle, lift: DEFAULT_LIFT });
    const points = samples(lift);
    const cosRamp = Math.cos(lift.rampAngle);

    points.forEach(point => {
      expect(Object.values(point).every(value => typeof value !== "number" || Number.isFinite(value))).toBe(true);
      expect(point.y).toBeGreaterThanOrEqual(-1e-9);
      expect(point.y).toBeLessThanOrEqual(crest.y + crestRise(lift) + 1e-9);
    });
    expect(
      lift.crestRadius * Math.max(0, Math.cos(dropAngle) - cosRamp) + lift.footRadius * (1 - cosRamp)
    ).toBeLessThanOrEqual(crest.y + 1e-9);
  });

  test("sin subida, los carros esperan en un andén a la altura de A", () => {
    const platform = createLift({ crest: { x: 40, y: 12 }, dropAngle: degrees(-10), lift: null });

    expect(platform.kind).toBe("platform");
    expect(liftGeometryAt(platform, 7)).toEqual({
      x: 33,
      y: 12,
      angle: 0,
      curvature: 0,
      kind: "platform",
      section: "Estación",
      segmentIndex: -1
    });
  });

  test("más allá de la base, la subida sigue por el suelo", () => {
    const lift = buildLift(TRACKS[0][1]);
    const beyond = liftGeometryAt(lift, lift.length + 5);

    expect(beyond.y).toBe(0);
    expect(beyond.x).toBeCloseTo(lift.base.x - 5, 9);
    expect(beyond.angle).toBe(0);
    expect(beyond.curvature).toBe(0);
  });

  test("la subida se calcula una vez por trazado", () => {
    const track = TRACKS[0][1];

    expect(buildLift(track)).toBe(buildLift(track));
  });
});

describe("Riel completo: subida, vía y prolongación", () => {
  const track = TRACKS[0][1];

  test("antes de A es la subida y sobre la vía es la vía", () => {
    expect(railGeometryAt(track, -3)).toEqual(liftGeometryAt(buildLift(track), 3));
    expect(railGeometryAt(track, 42)).toEqual(geometryAt(track, 42));
  });

  test("pasado F, el riel sigue por la tangente final", () => {
    const end = geometryAt(track, track.totalLength);
    const past = railGeometryAt(track, track.totalLength + 2);

    expect(Math.hypot(past.x - end.x, past.y - end.y)).toBeCloseTo(2, 9);
    expect(Math.atan2(past.y - end.y, past.x - end.x)).toBeCloseTo(end.angle, 9);
    expect(past.curvature).toBe(0);
    expect(past.section).toBe(end.section);
  });
});

describe("Subida dibujada", () => {
  const lift = buildLift(TRACKS[0][1]);

  test("la polilínea va de la base a A", () => {
    const points = liftPolyline(lift);

    expect(points[0]).toEqual(lift.base);
    expect(points.at(-1).x).toBeCloseTo(lift.crest.x, 9);
    expect(points.at(-1).y).toBeCloseTo(lift.crest.y, 9);
  });

  test("la altura en una abscisa es la del camino, y 0 fuera de la subida", () => {
    const middle = liftGeometryAt(lift, lift.length / 2);

    expect(liftHeightAt(lift, middle.x)).toBeCloseTo(middle.y, 6);
    expect(liftHeightAt(lift, lift.crest.x)).toBeCloseTo(lift.crest.y, 6);
    expect(liftHeightAt(lift, lift.base.x - 1)).toBe(0);
    expect(liftHeightAt(lift, lift.crest.x + 1)).toBe(0);
  });
});
