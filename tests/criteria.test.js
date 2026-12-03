import { describe, test, expect } from "vitest";
import { evaluateState, buildTrack, resolveConfig, runSimulation, geometryAt, findScenario } from "../src/physics/index.js";
import { steepDropConfig } from "./helpers.js";

const strict = resolveConfig({ mapId: "reference", trainCars: 2, mass: 1150 });
const wheels = resolveConfig({ mapId: "reference", trainCars: 3, mass: 1725, contactModel: "safety-wheels" });
const track = buildTrack(strict);
const loopIndex = track.segments.findIndex(segment => segment.kind === "loop");
const dropIndex = track.segments.findIndex(segment => segment.section === "Caída inicial");

/** Carro en el loop (el delantero) con su carga y su normal. */
const inLoop = (load, normal) => ({ distance: 100, load, normal, x: 100, y: 5, section: "Loop 1", segmentIndex: loopIndex });
/** Carro en la caída inicial, lejos del delantero. */
const onDrop = (load, normal) => ({ distance: 30, load, normal, x: 40, y: 20, section: "Caída inicial", segmentIndex: dropIndex });

/** Estado del tren armado a mano: el delantero en el loop y el resto donde digan sus carros. */
function trainState(cars) {
  const loads = cars.map(car => car.load);
  const normals = cars.map(car => car.normal);
  const loopNormals = cars.filter(car => car.segmentIndex === loopIndex).map(car => car.normal);
  return {
    time: 12,
    distance: 100,
    velocity: 10,
    speed: 10,
    angle: 0,
    kind: "loop",
    section: "Loop 1",
    segmentIndex: loopIndex,
    position: { x: 100, y: 5 },
    zoneKind: null,
    tangentialAcceleration: 0,
    springCompression: 0,
    forces: { normal: Math.max(...loads) * 1000, trim: 0 },
    load: Math.max(...loads),
    minCarLoad: Math.min(...loads),
    minNormal: Math.min(...normals),
    minLoopNormal: loopNormals.length ? Math.min(...loopNormals) : null,
    cars
  };
}

/** Lo que importa de un evento para ubicarlo. */
const where = event => ({ section: event.section, position: event.position, x: event.x, y: event.y, car: event.car });
const DROP = { section: "Caída inicial", position: 30, x: 40, y: 20, car: 1 };

describe("El incumplimiento señala al carro que lo produjo", () => {
  test("la fuerza g máxima, en el carro más cargado", () => {
    const result = evaluateState(trainState([inLoop(2, 500), onDrop(5.6, 900)]), strict, track);

    expect(result?.event.code).toBe("max-load");
    expect(where(result.event)).toEqual(DROP);
  });

  test("la fuerza g mínima, en el carro más liviano", () => {
    const result = evaluateState(trainState([inLoop(2, 500), onDrop(-1.5, -200), inLoop(1, 300)]), wheels, track);

    expect(result?.event.code).toBe("min-load");
    expect(where(result.event)).toEqual(DROP);
  });

  test("la pérdida de contacto, en el carro de menor normal", () => {
    const result = evaluateState(trainState([inLoop(2, 500), onDrop(-0.1, -10)]), strict, track);

    expect(result?.event.code).toBe("contact");
    expect(where(result.event)).toEqual(DROP);
  });

  test("con ruedas anti-levantamiento, el contacto en el loop se busca solo entre los carros del loop", () => {
    const result = evaluateState(trainState([inLoop(1, 500), onDrop(-0.5, -100), { ...inLoop(-0.1, -5), distance: 96.75, x: 97, y: 9 }]), wheels, track);

    expect(result?.event.code).toBe("loop-contact");
    expect(where(result.event)).toEqual({ section: "Loop 1", position: 96.75, x: 97, y: 9, car: 2 });
  });

  test("con un carro, el evento es el del delantero y no nombra carro", () => {
    const { cars, minCarLoad, minNormal, minLoopNormal, ...single } = trainState([onDrop(5.6, 900)]);
    const result = evaluateState(single, resolveConfig({ mapId: "reference" }), track);

    expect(result?.event.code).toBe("max-load");
    expect(result.event.section).toBe("Loop 1");
    expect("car" in result.event).toBe(false);
  });

  test("con una caída de 34°, un tren de 3 carros llenos cruza la cima de la subida sin perder contacto", () => {
    const run = runSimulation(steepDropConfig(3));

    expect(run.verdict.violations.filter(event => event.section === "Subida")).toEqual([]);
  });

  test("un incumplimiento del último carro en la cima señala la cima, no la caída", () => {
    // Caída de 33,7° con 6 carros llenos: 3 cruzan la cima de 8 m, pero el último pierde contacto en ella.
    const run = runSimulation(steepDropConfig(6));
    const [event] = run.verdict.violations;
    const a = geometryAt(run.track, 0);

    expect(event.code).toBe("contact");
    expect(event.section).toBe("Subida");
    expect(event.car).toBe(5);
    expect(event.position).toBeLessThan(0);
    expect(event.y).toBeGreaterThanOrEqual(a.y - 1);
  });
});

describe("Los extremos y los tramos nombran al carro que los produjo", () => {
  const config = resolveConfig({ ...findScenario("airtime").config, contactModel: "safety-wheels", trainCars: 3 });
  const run = runSimulation(config);
  const { summary } = run.verdict;
  const carsInSection = index => run.history.flatMap(state => state.cars.filter(car => car.segmentIndex === index));

  test("la fuerza g mínima se ubica en el carro más liviano de ese instante", () => {
    const state = run.history.find(candidate => candidate.time === summary.minLoad.time);
    const lightest = state.cars.reduce((best, car) => (car.load < best.load ? car : best));

    expect(summary.minLoad.value).toBe(lightest.load);
    expect(summary.minLoad.section).toBe(lightest.section);
    expect(summary.minLoad.distance).toBe(lightest.distance);
    expect(summary.minLoad.car).toBe(state.cars.indexOf(lightest));
  });

  test("la fuerza g máxima se ubica en el carro más cargado de ese instante", () => {
    const state = run.history.find(candidate => candidate.time === summary.maxLoad.time);
    const heaviest = state.cars.reduce((best, car) => (car.load > best.load ? car : best));

    expect(summary.maxLoad.section).toBe(heaviest.section);
    expect(summary.maxLoad.distance).toBe(heaviest.distance);
  });

  test("la fuerza g de cada tramo sale de los carros que pasaron por ese tramo", () => {
    for (const section of summary.sections.filter(candidate => candidate.reached)) {
      const loads = carsInSection(section.index).map(car => car.load);

      expect(section.maxLoad, section.name).toBe(Math.max(...loads));
      expect(section.minLoad, section.name).toBe(Math.min(...loads));
    }
  });
});
