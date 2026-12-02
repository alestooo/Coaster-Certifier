import { describe, test, expect } from "vitest";
import {
  buildTrack,
  resolveConfig,
  buildLift,
  railGeometryAt,
  trainPose,
  couplingLength,
  CAR_BOGIE_SPACING_M,
  CAR_HINGE_OFFSET_M,
  CAR_LENGTH_M,
  CAR_ROOF_LENGTH_M,
  CAR_BODY_BOTTOM_M,
  CAR_BODY_TOP_M,
  DEFAULT_LIFT
} from "../src/physics/index.js";
import { findScenario } from "../src/physics/scenarios.js";
import { MAPS } from "../src/game/maps.ts";

const MM = 0.001;
/** Carrocería en el marco del carro: a lo largo de la cuerda y sobre su normal izquierda (m). */
const BODY = Object.freeze({ base: CAR_LENGTH_M / 2, roof: CAR_ROOF_LENGTH_M / 2, bottom: CAR_BODY_BOTTOM_M, top: CAR_BODY_TOP_M });
/**
 * Diferencia máxima medida entre la distancia de la pose y la de la física
 * en el anexo con 6 carros (m): 10,65 cm en el último carro en la cima del
 * loop, la suma de cinco enganches de unos 2 cm.
 */
const MAX_DRIFT_M = 0.11;

const TRACKS = [
  ...MAPS.filter(map => map.available).map(map => [map.name, map.template]),
  ["Escenario del anexo", findScenario("certification").config],
  ["Tres loops", findScenario("three-loops").config]
].map(([name, input]) => [name, buildTrack(resolveConfig(input))]);

const annex = TRACKS.find(([name]) => name === "Escenario del anexo")[1];

/** Personalizado con un loop de 1 m de alto y 0,5 m de radio en la cima, y una colina de 1 m de radio. */
const tight = buildTrack(
  resolveConfig({
    initialHeight: 20,
    trackWidth: 160,
    track: [
      { type: "start", lift: { ...DEFAULT_LIFT } },
      { type: "point", x: 40, y: 0 },
      { type: "point", x: 60, y: 0, loop: { height: 1, topRadius: 0.5 } },
      { type: "hill", x: 90, height: 3, crestRadius: 1 },
      { type: "end", x: 140 }
    ]
  })
);

const poseOf = (track, lead, trainCars, carSpacing = 3.25) => trainPose(track, buildLift(track), lead, { trainCars, carSpacing });
const gap = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

/** Esquinas de la carrocería trapezoidal en el mundo. */
function body(car) {
  const along = { x: Math.cos(car.angle), y: Math.sin(car.angle) };
  const normal = { x: -along.y, y: along.x };
  const at = (u, v) => ({ x: car.center.x + along.x * u + normal.x * v, y: car.center.y + along.y * u + normal.y * v });
  return {
    rearTop: at(-BODY.roof, BODY.top),
    rearBottom: at(-BODY.base, BODY.bottom),
    frontBottom: at(BODY.base, BODY.bottom),
    frontTop: at(BODY.roof, BODY.top)
  };
}

/** Prueba de ejes separadores para dos polígonos convexos: se solapan si se solapan sobre la normal de cada lado. */
function overlaps(a, b) {
  const corners = box => [box.rearTop, box.rearBottom, box.frontBottom, box.frontTop];
  const normals = box =>
    corners(box).map((point, index, all) => {
      const next = all[(index + 1) % all.length];
      return { x: point.y - next.y, y: next.x - point.x };
    });
  return [...normals(a), ...normals(b)].every(axis => {
    const project = box => corners(box).map(point => point.x * axis.x + point.y * axis.y);
    const [pa, pb] = [project(a), project(b)];
    return Math.min(Math.max(...pa), Math.max(...pb)) - Math.max(Math.min(...pa), Math.min(...pb)) > 1e-9;
  });
}

describe("Pose rígida del tren", () => {
  test("en una recta el tren queda como en reposo", () => {
    const lead = annex.brakeStart + 15;
    const pose = poseOf(annex, lead, 3);

    pose.forEach((car, index) => {
      expect(car.angle).toBeCloseTo(0, 9);
      expect(car.distance).toBeCloseTo(lead - index * 3.25, 6);
      expect(car.forced).toBe(false);
      if (index > 0) {
        expect(gap(car.center, pose[index - 1].center)).toBeCloseTo(3.25, 6);
        expect(gap(car.frontHinge, pose[index - 1].rearHinge)).toBeCloseTo(couplingLength({ carSpacing: 3.25 }), 6);
      }
    });
  });

  test.each(
    TRACKS.flatMap(([name, track]) => [
      [`${name}, 6 carros a 3,25 m`, track, 6, 3.25],
      [`${name}, 12 carros a 6 m`, track, 12, 6]
    ])
  )("barras de largo constante, ejes sobre el riel y carrocerías sin solaparse en todo el recorrido (%s)", (_, track, cars, spacing) => {
    const bar = couplingLength({ carSpacing: spacing });

    for (let lead = 0; lead <= track.totalLength; lead += 1) {
      const pose = poseOf(track, lead, cars, spacing);
      expect(pose).toHaveLength(cars);

      pose.forEach((car, index) => {
        const where = `s = ${lead}, carro ${index + 1}`;
        expect(car.forced, where).toBe(false);
        expect(Math.abs(gap(car.front, car.rear) - CAR_BOGIE_SPACING_M), where).toBeLessThan(MM);
        for (const axle of [car.front, car.rear]) expect(gap(axle, railGeometryAt(track, axle.distance)), where).toBeLessThan(MM);
        if (index === 0) return;
        expect(Math.abs(gap(car.frontHinge, pose[index - 1].rearHinge) - bar), where).toBeLessThan(MM);
        expect(overlaps(body(car), body(pose[index - 1])), where).toBe(false);
      });
    }
  });

  test("con loops y colinas más cerrados que un carro, la pose sigue siendo válida y continua", () => {
    let previous = poseOf(tight, 50, 6);
    let forced = false;

    for (let lead = 50.01; lead <= 100; lead += 0.01) {
      const pose = poseOf(tight, lead, 6);
      pose.forEach((car, index) => {
        const values = [car.center.x, car.center.y, car.angle, car.distance, car.frontHinge.x, car.rearHinge.y];
        expect(values.every(Number.isFinite), `s = ${lead.toFixed(2)}, carro ${index + 1}`).toBe(true);
        expect(gap(car.center, previous[index].center), `s = ${lead.toFixed(2)}, carro ${index + 1}`).toBeLessThan(0.1);
        forced ||= car.forced;
      });
      previous = pose;
    }

    expect(forced).toBe(true);
  });

  test("la cuña se cierra por dentro de la curva", () => {
    const gaps = lead => {
      const [ahead, behind] = poseOf(annex, lead, 2).map(body);
      return { top: gap(ahead.rearTop, behind.frontTop), bottom: gap(ahead.rearBottom, behind.frontBottom) };
    };
    const loop = annex.sections.find(section => section.name === "Loop 1");
    const straight = gaps(annex.brakeStart + 15);
    const curve = gaps(loop.start + 8);

    // Las articulaciones están sobre la línea del chasis: en una curva cóncava todo lo que está por encima se acerca,
    // y más cuanto más alto (los techos más que la base).
    expect(curve.bottom).toBeLessThan(straight.bottom);
    expect(straight.top - curve.top).toBeGreaterThan(2 * (straight.bottom - curve.bottom));
  });

  test("la diferencia con la física está acotada", () => {
    let drift = 0;
    for (let lead = 0; lead <= annex.totalLength; lead += 0.5) {
      poseOf(annex, lead, 6).forEach((car, index) => {
        drift = Math.max(drift, Math.abs(car.distance - (lead - index * 3.25)));
      });
    }

    expect(drift).toBeLessThanOrEqual(MAX_DRIFT_M);
  });

  test("calcular la pose es rápido", () => {
    const lift = buildLift(annex);
    const started = performance.now();
    for (let call = 0; call < 200; call++) trainPose(annex, lift, (call * 7.3) % annex.totalLength, { trainCars: 6, carSpacing: 3.25 });

    expect((performance.now() - started) / 200).toBeLessThan(3);
  });

  test("las articulaciones están sobre la cuerda, a 1,33 m del centro", () => {
    const [car] = poseOf(annex, 40, 1);

    expect(gap(car.frontHinge, car.center)).toBeCloseTo(CAR_HINGE_OFFSET_M, 9);
    expect(gap(car.rearHinge, car.center)).toBeCloseTo(CAR_HINGE_OFFSET_M, 9);
    expect(Math.atan2(car.frontHinge.y - car.rearHinge.y, car.frontHinge.x - car.rearHinge.x)).toBeCloseTo(car.angle, 9);
  });
});
