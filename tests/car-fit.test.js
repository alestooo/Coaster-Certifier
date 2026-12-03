import { describe, test, expect } from "vitest";
import {
  buildTrack,
  buildLift,
  resolveConfig,
  runSimulation,
  findScenario,
  tightestCurve,
  carFitCheck,
  MIN_CONCAVE_CAR_RADIUS_M,
  MIN_CONVEX_CAR_RADIUS_M,
  LIFT_MIN_CREST_RADIUS_M,
  DEFAULT_LIFT
} from "../src/physics/index.js";
import { mapTemplate, MAPS } from "../src/game/maps.ts";
import { SCENARIOS } from "../src/physics/scenarios.js";

const ANNEX = findScenario("certification").config;

/** Personalizado con un solo elemento cerrado: un loop o una colina. */
function custom(element) {
  return resolveConfig({
    initialHeight: 20,
    trackWidth: 160,
    track: [{ type: "start", lift: { ...DEFAULT_LIFT } }, { type: "point", x: 40, y: 0 }, element, { type: "end", x: 140 }]
  });
}

const loopOf = topRadius => custom({ type: "point", x: 60, y: 0, loop: { height: Math.max(1, 4 * topRadius), topRadius } });

describe("Radio mínimo para carros de 2,8 m", () => {
  test("el anexo cumple", () => {
    const check = carFitCheck(resolveConfig(ANNEX));

    expect(check.id).toBe("car-radius");
    expect(check.name).toBe("Radio mínimo para carros de 2,8 m");
    expect(check.severity).toBe("warning");
    expect(check.formula).toBe("R ≥ R_mín");
    expect(check.ok).toBe(true);
  });

  test("ningún mapa ni escenario de ejemplo lo incumple", () => {
    const inputs = [...MAPS.filter(map => map.template).map(map => map.template), ...SCENARIOS.map(scenario => scenario.config)];

    for (const input of inputs) expect(carFitCheck(resolveConfig(input)).ok).toBe(true);
  });

  test("un loop de 0,5 m de radio en la cima no cumple y señala el loop", () => {
    const check = carFitCheck(loopOf(0.5));

    expect(check.ok).toBe(false);
    expect(check.where).toBe("Loop 1");
    expect(check.curve).toBe("concave");
    expect(check.actual).toBeCloseTo(0.5, 2);
    expect(check.limit).toBe(MIN_CONCAVE_CAR_RADIUS_M);
    expect(check.detail).toBe("R = 0.50 m en Loop 1 (curva cóncava) frente a R_mín = 3.00 m");
  });

  test("la cima convexa de la subida nunca es la más exigente: el pie es cóncavo y tiene a lo sumo su radio", () => {
    const track = buildTrack(resolveConfig(mapTemplate("custom")));
    const lift = buildLift(track);

    expect(MIN_CONVEX_CAR_RADIUS_M).toBeLessThan(MIN_CONCAVE_CAR_RADIUS_M);
    expect(lift.crestRadius).toBeGreaterThanOrEqual(lift.footRadius);
    expect(tightestCurve(track).concave).toBe(true);
    expect(carFitCheck(loopOf(2)).ok).toBe(false);
  });

  test("tras una caída de 55°, la cima de la subida tiene 8 m y la curva señalada es la del pie de la caída", () => {
    const config = custom({ type: "point", x: 90, y: 0 });
    const steep = resolveConfig({ ...config, track: [config.track[0], { type: "point", x: 14, y: 0 }, config.track.at(-1)] });
    const check = carFitCheck(steep);

    expect(buildLift(buildTrack(steep)).crestRadius).toBeCloseTo(LIFT_MIN_CREST_RADIUS_M, 9);
    expect(check.where).toBe("Caída inicial");
    expect(check.curve).toBe("concave");
  });

  test("la curva más exigente puede ser la de la subida", () => {
    const track = buildTrack(resolveConfig(mapTemplate("custom")));
    const curve = tightestCurve(track);

    expect(curve.section).toBe("Subida");
    expect(curve.concave).toBe(true);
    expect(curve.radius).toBeCloseTo(buildLift(track).footRadius, 9);
    expect(curve.distance).toBeLessThan(0);
  });

  test("sin subida, el andén no suma curvas", () => {
    const config = resolveConfig({
      initialHeight: 5,
      initialSpeed: 8,
      trackWidth: 120,
      track: [{ type: "start" }, { type: "point", x: 40, y: 5 }, { type: "end", x: 110 }]
    });
    const track = buildTrack(config);
    const curve = tightestCurve(track);

    expect(buildLift(track).kind).toBe("platform");
    expect(curve.section).not.toBe("Subida");
    expect(curve.distance).toBeGreaterThanOrEqual(0);
    expect(Number.isFinite(curve.radius)).toBe(true);
    expect(carFitCheck(config).ok).toBe(true);
  });

  test("el dictamen de la librería no la trae (el headless queda igual)", () => {
    const run = runSimulation(resolveConfig(ANNEX));

    expect(run.verdict.designChecks.some(check => check.id === "car-radius")).toBe(false);
  });
});
