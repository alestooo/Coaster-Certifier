import { describe, test, expect } from "vitest";
import { runSimulation, resolveConfig, findScenario, buildTrack, railGeometryAt } from "../src/physics/index.js";
import { sampleHistory } from "../src/lib/sampling.ts";
import { stateAt, timeIndex } from "../src/lib/playback-state.ts";

const ANNEX = resolveConfig(findScenario("certification").config);
const annexRun = runSimulation(ANNEX);
const track = annexRun.track;

/** Muestra armada a mano a partir de un estado real, con los campos que se interpolan movidos. */
function sample(base, time, distance, scale, status, events) {
  return {
    ...base,
    time,
    distance,
    velocity: 10 * scale,
    speed: 10 * scale,
    load: 2 * scale,
    tangentialAcceleration: -3 * scale,
    normalAcceleration: 5 * scale,
    springCompression: 0.1 * scale,
    forces: Object.fromEntries(Object.keys(base.forces).map(key => [key, 100 * scale])),
    energies: Object.fromEntries(Object.keys(base.energies).map(key => [key, 1000 * scale])),
    status,
    events
  };
}

describe("Estado del recorrido en cualquier instante", () => {
  const base = annexRun.history[10];
  const event = { code: "max-load" };
  const before = sample(base, 2, 20, 1, "running", []);
  const after = sample(base, 2.4, 24, 3, "rejected", [event]);
  const history = [before, after];

  test("a un cuarto entre dos muestras, los campos lineales valen el promedio ponderado", () => {
    const state = stateAt(history, track, 2.1);

    expect(state.time).toBeCloseTo(2.1, 12);
    expect(state.distance).toBeCloseTo(21, 12);
    expect(state.velocity).toBeCloseTo(15, 12);
    expect(state.speed).toBeCloseTo(15, 12);
    expect(state.load).toBeCloseTo(3, 12);
    expect(state.tangentialAcceleration).toBeCloseTo(-4.5, 12);
    expect(state.normalAcceleration).toBeCloseTo(7.5, 12);
    expect(state.springCompression).toBeCloseTo(0.15, 12);
    for (const value of Object.values(state.forces)) expect(value).toBeCloseTo(150, 9);
    for (const value of Object.values(state.energies)) expect(value).toBeCloseTo(1500, 9);
  });

  test("la posición sale de la geometría, y el estado y los eventos son los de la muestra anterior", () => {
    const state = stateAt(history, track, 2.1);
    const geometry = railGeometryAt(track, 21);

    expect(state.position).toEqual({ x: geometry.x, y: geometry.y });
    expect(state.angle).toBe(geometry.angle);
    expect(state.curvature).toBe(geometry.curvature);
    expect(state.section).toBe(geometry.section);
    expect(state.segmentIndex).toBe(geometry.segmentIndex);
    expect(state.kind).toBe(geometry.kind);
    expect(state.status).toBe("running");
    expect(state.events).toEqual([]);
  });

  test("en el instante de una muestra devuelve sus valores; fuera de rango, la primera o la última", () => {
    expect(stateAt(history, track, 2)).toBe(before);
    expect(stateAt(history, track, 2.4)).toBe(after);
    expect(stateAt(history, track, 0)).toBe(before);
    expect(stateAt(history, track, -1)).toBe(before);
    expect(stateAt(history, track, 9)).toBe(after);
    expect(stateAt(history, track, 9).status).toBe("rejected");
  });

  test("el índice es el de la última muestra con t ≤ el instante", () => {
    const times = [0, 0.5, 1, 1.5].map(time => ({ time }));

    expect(timeIndex(times, -1)).toBe(0);
    expect(timeIndex(times, 0)).toBe(0);
    expect(timeIndex(times, 0.7)).toBe(1);
    expect(timeIndex(times, 1)).toBe(2);
    expect(timeIndex(times, 7)).toBe(3);
  });

  test("con el historial muestreado del anexo, la distancia difiere menos de 1 cm de la simulada", () => {
    const sampled = sampleHistory(annexRun.history);
    let worst = 0;
    for (const state of annexRun.history) worst = Math.max(worst, Math.abs(stateAt(sampled, track, state.time).distance - state.distance));

    expect(worst).toBeLessThan(0.01);
  });

  test("con varios carros, cada carro se interpola y se ubica sobre el riel", () => {
    const config = resolveConfig({ ...findScenario("certification").config, trainCars: 3, mass: 1725, contactModel: "safety-wheels" });
    const run = runSimulation(config);
    const sampled = sampleHistory(run.history);
    const middle = run.history[Math.floor(run.history.length / 2)];
    const state = stateAt(sampled, run.track, middle.time);

    expect(state.cars).toHaveLength(3);
    state.cars.forEach((car, index) => {
      const geometry = railGeometryAt(run.track, car.distance);
      expect(Math.abs(car.distance - middle.cars[index].distance)).toBeLessThan(0.01);
      expect(Math.abs(car.load - middle.cars[index].load)).toBeLessThan(0.05);
      expect({ x: car.x, y: car.y, section: car.section, segmentIndex: car.segmentIndex }).toEqual({
        x: geometry.x,
        y: geometry.y,
        section: geometry.section,
        segmentIndex: geometry.segmentIndex
      });
    });
  });

  test("consultar no recorre el historial: con 30 000 muestras cuesta casi lo mismo que con 300", () => {
    const build = length => Array.from({ length }, (_, index) => ({ ...annexRun.history[index % annexRun.history.length], time: index * 0.001 }));
    const [long, short] = [build(30000), build(300)];
    const CALLS = 5000;
    const timeOf = history => {
      const started = performance.now();
      for (let call = 0; call < CALLS; call++) stateAt(history, track, ((call * 7919) % history.length) * 0.001 + 0.0004);
      return performance.now() - started;
    };
    // Calentamiento y rondas alternadas: la carga de los otros procesos de la suite afecta a los dos por igual.
    timeOf(long);
    timeOf(short);
    const rounds = Array.from({ length: 5 }, () => [timeOf(long), timeOf(short)]);
    const best = column => Math.min(...rounds.map(round => round[column]));

    expect(best(0)).toBeLessThan(3 * best(1));
    // Y cada consulta cabe de sobra en un cuadro (16 ms): en reposo tarda unos 2,5 µs.
    expect((best(0) / CALLS) * 1000).toBeLessThan(50);
  });
});
