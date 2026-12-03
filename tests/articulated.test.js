import { describe, test, expect } from "vitest";
import { runSimulation, resolveConfig, buildTrack, calculateForces, DEFAULT_CONFIG } from "../src/physics/index.js";
import { energyRows } from "../src/lib/report-text.ts";
import { loadProfile } from "../src/lib/load-profile.ts";
import { estimateRide, findScenario } from "../src/physics/index.js";
import { mapTemplate } from "../src/game/maps.ts";
import { trainForces } from "../src/physics/dynamics/train.js";
import { buildLift, liftGeometryAt, normalForce, loadFactor } from "../src/physics/index.js";
import { FULL_CAR_MASS } from "./helpers.js";
import { insertAfter } from "../src/lib/track-edit.ts";

/** Trazado del anexo con N carros (masa total 600 kg). */
const annex = (cars, extra = {}) => resolveConfig({ mapId: "reference", mass: 600, trainCars: cars, ...extra });

/** Escenario del anexo con N carros llenos. */
const fullAnnex = cars => resolveConfig({ ...findScenario("certification").config, trainCars: cars, mass: cars * FULL_CAR_MASS });

describe("Tren articulado", () => {
  test("con un carro, la corrida es idéntica a la partícula", () => {
    const particle = runSimulation({ mapId: "reference", mass: 600 });
    const single = runSimulation(annex(1));

    expect(single.history.length).toBe(particle.history.length);
    expect(single.final).toEqual(particle.final);
    expect(single.verdict.summary.maxLoad.value).toBe(particle.verdict.summary.maxLoad.value);
  });

  test("un carro detrás de A va por el empalme de la cima, con su curvatura", () => {
    const config = annex(2);
    const track = buildTrack(config);
    const speed = 6;
    const { cars } = trainForces(track, config, config.carSpacing - 1, speed);
    const crest = liftGeometryAt(buildLift(track), 1);
    const mass = config.mass / 2;

    expect(crest.curvature).toBeLessThan(0);
    expect(cars[1].y).toBeCloseTo(crest.y, 9);
    expect(cars[1].load).toBeCloseTo(loadFactor(normalForce(mass, config.gravity, crest.angle, crest.curvature, speed), mass, config.gravity), 9);
  });

  test("con dos carros la diferencia de fuerza g máxima es chica", () => {
    const particle = runSimulation(annex(1)).verdict.summary.maxLoad.value;
    const two = runSimulation(annex(2)).verdict.summary.maxLoad.value;

    expect(Math.abs(two - particle) / particle).toBeLessThan(0.05);
  });

  test("con seis carros la fuerza g cambia a lo largo del tren: el delantero es el más cargado en la base del loop", () => {
    const run = runSimulation(fullAnnex(6));
    const peak = index => Math.max(...run.history.map(state => state.cars[index].load));

    expect(run.final.status).toBe("finished");
    expect(peak(0)).toBeGreaterThan(peak(5) + 0.1);
    expect(run.verdict.summary.maxLoad.value).toBeCloseTo(peak(0), 9);
  });

  test("el centro de masa de un tren largo sale por debajo de A: en el anexo llega con menos energía que la partícula", () => {
    // Con el delantero en A, los de atrás todavía van por la cima y la rampa de la subida.
    const particle = runSimulation(fullAnnex(1));
    const six = runSimulation(fullAnnex(6));
    const perKilogram = run => run.history[0].energies.initial / run.config.mass;

    expect(perKilogram(six)).toBeLessThan(perKilogram(particle));
    expect(six.verdict.summary.maxLoad.value).toBeLessThan(particle.verdict.summary.maxLoad.value);
  });

  test("al arrancar, los carros en la subida no tiran el tren hacia atrás: la cadena lo sostiene a v_c", () => {
    const config = annex(6, { initialSpeed: 2 });
    const { history, verdict } = runSimulation(config);

    const onChain = history.filter(state => state.distance < 5 * config.carSpacing);
    expect(onChain.length).toBeGreaterThan(5);
    for (const state of onChain) expect(state.velocity).toBeGreaterThanOrEqual(2 - 1e-6);
    expect(verdict.violations.every(violation => violation.code !== "reverse")).toBe(true);
    // El trabajo de la cadena entra al balance.
    for (const state of history) expect(Math.abs(state.energies.balanceError) / (state.energies.initial / 1000)).toBeLessThan(1);
  });

  test("los frenos actúan solo sobre los carros que están en la zona", () => {
    const config = annex(4);
    const track = buildTrack(config);
    const leadInside = track.brakeStart + config.carSpacing / 2;
    const allInside = track.brakeStart + 4 * config.carSpacing;

    const lead = calculateForces(track, config, leadInside, 10);
    const all = calculateForces(track, config, allInside, 10);

    expect(lead.brake).toBeCloseTo(-(config.mass / 4) * config.brakeDeceleration, 6);
    expect(all.brake).toBeCloseTo(-config.mass * config.brakeDeceleration, 6);
  });

  test("la fuerza g de cada carro sale de su propia posición; los criterios miran el peor", () => {
    const config = annex(3);
    const track = buildTrack(config);
    const loop = track.loops[0];

    const forces = calculateForces(track, config, loop.start + 10, 15);

    expect(forces.cars).toHaveLength(3);
    expect(forces.load).toBe(Math.max(...forces.cars.map(car => car.load)));
    expect(forces.minLoad).toBe(Math.min(...forces.cars.map(car => car.load)));
    expect(new Set(forces.cars.map(car => car.load.toFixed(6))).size).toBe(3);
  });

  test("sin subida, los carros detrás de A esperan en el andén horizontal", () => {
    const config = resolveConfig({ ...DEFAULT_CONFIG, mass: 600, trainCars: 3, initialHeight: 20, initialSpeed: 0, track: [{ type: "start" }, { type: "point", x: 60, y: 0 }, { type: "end", x: 200 }] });
    const track = buildTrack(config);

    const forces = calculateForces(track, config, 0, 0);

    expect(forces.cars[1].y).toBeCloseTo(20, 9);
    expect(forces.cars[2].angle).toBeCloseTo(0, 9);
  });

  test("el trabajo de la cadena va aparte: no se cuenta como energía de lanzadores", () => {
    // Con dos carros, el de atrás arranca en la cima curva y casi no frena al tren: con cuatro, dos van por la rampa y la cadena trabaja.
    const config = resolveConfig({ ...mapTemplate("reference"), mass: 2142, trainCars: 4 });
    const run = runSimulation(config);
    const summary = run.verdict.summary;

    const rows = energyRows(summary, config.trainCars);

    expect(summary.inputEnergy).toBe(0);
    expect(summary.chainEnergy).toBeGreaterThan(0);
    expect(rows.map(row => row.label)).not.toContain("Energía de entrada (lanzadores)");
    expect(rows.map(row => row.label)).toContain("Trabajo de la cadena (carros en la subida)");
    expect(rows[0].detail).toMatch(/centro de masa/);
    const last = run.history.at(-1).energies;
    // Balance con la cadena incluida: < 0,01 J por kJ.
    expect(Math.abs(last.mechanical + last.dissipated - last.initial - last.input - last.chainWork) / (last.initial / 1000)).toBeLessThan(1e-2);
    expect(last.balanceError).toBeCloseTo(last.mechanical + last.dissipated - last.initial - last.input - last.chainWork, 6);
  });

  test("con varios carros los valores no se contradicen: tramos, normal y fuerza g del mismo carro", () => {
    const config = resolveConfig({ ...findScenario("airtime").config, contactModel: "safety-wheels", trainCars: 3 });
    const run = runSimulation(config);
    const summary = run.verdict.summary;

    // La fuerza g mínima por tramo sale del carro más liviano, como la global.
    expect(Math.min(...summary.sections.filter(section => section.reached).map(section => section.minLoad))).toBeCloseTo(summary.minLoad.value, 9);
    // La normal informada es la del carro más cargado, para todo el tren: N = n·m·g.
    for (const state of run.history.slice(0, 200)) expect(state.forces.normal).toBeCloseTo(state.load * config.mass * config.gravity, 6);
  });

  test("con varios carros, la franja pinta la fuerza g de cada carro en su propia posición", () => {
    const track = buildTrack({ mapId: "reference" });
    const at = (distance, lead, rear) => ({ distance, load: lead, cars: [{ distance, load: lead }, { distance: distance - 3.25, load: rear }] });

    const bins = loadProfile([at(10, 2, 1), at(10.2, 2, 1)], track, 0.5);

    expect(bins.find(bin => bin.from <= 10 && bin.to > 10).max).toBe(2);
    expect(bins.find(bin => bin.from <= 6.8 && bin.to > 6.8).max).toBe(1);
  });

  test("la flotación cuenta cuando flota cualquier carro", () => {
    const state = (time, load, minCarLoad) => ({ time, load, minCarLoad, distance: time, speed: 10, velocity: 10, forces: { brake: 0, damper: 0 }, energies: { dissipated: 0 } });
    const history = [state(0, 1, 1), state(1, 0.5, 0.1), state(2, 1, 1), state(3, 1, 1)];
    const run = { history, final: { ...history.at(-1), status: "running" }, track: buildTrack({ mapId: "reference" }), verdict: { summary: { maxSpeed: { value: 10 }, maxLoad: { value: 1 }, minLoad: { value: 0.1 }, inputEnergy: 0 } } };

    expect(estimateRide(resolveConfig({ mapId: "reference" }), run).motion.floatSeconds).toBeCloseTo(1, 9);
  });

  test("la cadena no sostiene a un tren que retrocede: su trabajo nunca baja", () => {
    // Colina más alta que A: el tren vuelve y los carros de atrás retroceden hacia la subida.
    const config = resolveConfig({
      ...DEFAULT_CONFIG,
      mass: 600,
      trainCars: 3,
      friction: 0,
      minSpeed: 0,
      maxTime: 60,
      initialHeight: 8,
      track: [{ type: "start", lift: { angle: 0.6, efficiency: 0.8, chainSpeed: 2 } }, { type: "point", x: 40, y: 0 }, { type: "hill", x: 110, height: 14, crestRadius: 30 }, { type: "end", x: 240 }]
    });

    const { history } = runSimulation(config, { timeStep: 0.02 });

    expect(history.some(state => state.velocity < 0 && state.distance < 2 * config.carSpacing)).toBe(true);
    for (let index = 1; index < history.length; index++) {
      expect(history[index].energies.chainWork).toBeGreaterThanOrEqual(history[index - 1].energies.chainWork - 1e-9);
    }
  });
});

describe("Fuerzas tangenciales de cada carro", () => {
  const SHARED = ["friction", "brake", "booster", "trim", "spring", "damper", "air"];

  /** Anexo con N carros, aire, un lanzador después de A y frenos de ajuste antes de E. */
  function annexWithZones(cars, extra = {}) {
    const config = annex(cars, { airDragArea: 1.2, ...extra });
    const withBooster = insertAfter(config, 0, "booster");
    if ("error" in withBooster) throw new Error(withBooster.error);
    const boosted = resolveConfig({ ...config, track: withBooster.track });
    const withTrim = insertAfter(boosted, boosted.track.length - 2, "trim");
    if ("error" in withTrim) throw new Error(withTrim.error);
    return resolveConfig({ ...boosted, track: withTrim.track });
  }

  test("las partes de los carros suman las fuerzas del tren", () => {
    // Arrange
    const config = annexWithZones(4);
    const track = buildTrack(config);
    const [booster, trim] = track.zones;
    const places = [booster.end + config.carSpacing, trim.start + 1.5 * config.carSpacing, track.brakeStart + 1.5 * config.carSpacing, track.loops[0].start + 10];

    for (const distance of places) {
      // Act
      const forces = calculateForces(track, config, distance, 12);

      // Assert
      for (const key of SHARED) {
        const sum = forces.cars.reduce((total, car) => total + car.forces[key], 0);
        expect(sum, `${key} en s = ${distance}`).toBeCloseTo(forces[key], 6);
      }
    }
  });

  test("el lanzador empuja solo a los carros que siguen adentro", () => {
    const config = annexWithZones(4);
    const track = buildTrack(config);
    const booster = track.zones.find(zone => zone.kind === "booster");

    const { cars, booster: total } = calculateForces(track, config, booster.end + config.carSpacing / 2, 10);

    expect(total).toBeGreaterThan(0);
    expect(cars[0].forces.booster).toBe(0);
    expect(cars[1].forces.booster).toBeGreaterThan(0);
  });

  test("los frenos de ajuste frenan solo a los carros que están en su zona", () => {
    const config = annexWithZones(4);
    const track = buildTrack(config);
    const trim = track.zones.find(zone => zone.kind === "trim");

    const { cars } = calculateForces(track, config, trim.start + config.carSpacing / 2, 10);

    expect(cars[0].forces.trim).toBeLessThan(0);
    expect(cars[2].forces.trim).toBe(0);
  });

  test("el freno de estación frena solo a los carros que pasaron E", () => {
    const config = annex(4);
    const track = buildTrack(config);

    const { cars, brake } = calculateForces(track, config, track.brakeStart + config.carSpacing / 2, 10);

    expect(cars[0].forces.brake).toBeCloseTo(brake, 9);
    expect(cars[1].forces.brake).toBe(0);
  });

  test("el resorte y el amortiguador empujan solo al carro delantero, enteros", () => {
    const config = annex(3, { brakeMode: "spring" });
    const track = buildTrack(config);

    const forces = calculateForces(track, config, track.brakeStart + 1, 5);

    expect(forces.spring).toBeLessThan(0);
    expect(forces.cars[0].forces.spring).toBe(forces.spring);
    expect(forces.cars[0].forces.damper).toBe(forces.damper);
    expect(forces.cars[1].forces.spring).toBe(0);
    expect(forces.cars[2].forces.damper).toBe(0);
  });

  test("la rodadura de cada carro sale de su propia normal", () => {
    const config = annex(3, { friction: 0.02 });
    const track = buildTrack(config);

    const { cars } = calculateForces(track, config, track.loops[0].start + 10, 15);

    expect(cars[0].normal).not.toBeCloseTo(cars[2].normal, 0);
    expect(cars[0].forces.friction / cars[2].forces.friction).toBeCloseTo(cars[0].normal / cars[2].normal, 9);
  });

  test("el aire se reparte por partes iguales: el modelo tiene un solo C_dA para el tren", () => {
    const config = annex(3, { airDragArea: 1.2 });
    const track = buildTrack(config);

    const { cars, air } = calculateForces(track, config, 50, 20);

    expect(air).toBeLessThan(0);
    for (const car of cars) expect(car.forces.air).toBeCloseTo(air / 3, 9);
  });

  test("cada instante de la corrida guarda las fuerzas de cada carro", () => {
    const { history } = runSimulation(annex(2));

    const state = history[Math.floor(history.length / 2)];

    expect(state.cars).toHaveLength(2);
    for (const key of SHARED) expect(typeof state.cars[0].forces[key]).toBe("number");
  });
});
