import { describe, test, expect } from "vitest";
import { FORCE_KINDS, forceArrows, MAX_ARROW_WEIGHTS } from "../src/ui/renderer/forces.js";

const CONFIG = { mass: 1000, gravity: 9.81 };
const W = CONFIG.mass * CONFIG.gravity;
const NO_FORCES = { normal: 0, tangential: 0, friction: 0, brake: 0, spring: 0, damper: 0, gravity: 0, air: 0, booster: 0, trim: 0 };

/** Estado de un instante con las fuerzas que se pidan (en N) y la fuerza g del tren. */
function stateWith(forces, extra = {}) {
  return { load: 1, forces: { ...NO_FORCES, ...forces }, ...extra };
}

const weightsOf = (arrows, id) => arrows.find(arrow => arrow.id === id)?.weights;

describe("Flechas de fuerzas sobre el carro delantero", () => {
  test("las siete fuerzas del diseño, en orden y con colores distintos", () => {
    expect(FORCE_KINDS.map(kind => kind.symbol)).toEqual(["P", "N", "f", "F_aire", "F_lanzador", "F_freno", "F_resorte"]);
    expect(new Set(FORCE_KINDS.map(kind => kind.color)).size).toBe(7);
    expect(FORCE_KINDS.every(kind => kind.name.length > 0)).toBe(true);
  });

  test("con un carro: P de un peso, N con la fuerza g y las tangenciales en pesos", () => {
    // Arrange
    const state = stateWith({ friction: -0.05 * W, air: -0.1 * W }, { load: 1.8 });

    // Act
    const arrows = forceArrows(state, CONFIG);

    // Assert
    expect(arrows.map(arrow => arrow.id)).toEqual(["weight", "normal", "friction", "air"]);
    expect(weightsOf(arrows, "weight")).toBe(1);
    expect(weightsOf(arrows, "normal")).toBeCloseTo(1.8, 9);
    expect(weightsOf(arrows, "friction")).toBeCloseTo(-0.05, 9);
    expect(weightsOf(arrows, "air")).toBeCloseTo(-0.1, 9);
    expect(arrows.find(arrow => arrow.id === "weight").axis).toBe("down");
    expect(arrows.find(arrow => arrow.id === "normal").axis).toBe("normal");
    expect(arrows.find(arrow => arrow.id === "air").axis).toBe("tangent");
  });

  test("en un tren, N es la del carro delantero, no la del más cargado", () => {
    const state = stateWith({}, { load: 3.4, cars: [{ load: 2.1 }, { load: 3.4 }] });

    expect(weightsOf(forceArrows(state, CONFIG), "normal")).toBeCloseTo(2.1, 9);
  });

  test("frenos de estación y de ajuste van juntos; resorte y amortiguador también", () => {
    const arrows = forceArrows(stateWith({ brake: -0.3 * W, trim: -0.2 * W, spring: -1 * W, damper: -0.25 * W }), CONFIG);

    expect(weightsOf(arrows, "brake")).toBeCloseTo(-0.5, 9);
    expect(weightsOf(arrows, "spring")).toBeCloseTo(-1.25, 9);
  });

  test("el lanzador empuja en el sentido de avance", () => {
    const arrows = forceArrows(stateWith({ booster: 0.4 * W }), CONFIG);

    expect(weightsOf(arrows, "booster")).toBeCloseTo(0.4, 9);
  });

  test("una fuerza enorme se recorta a seis pesos", () => {
    expect(MAX_ARROW_WEIGHTS).toBe(6);
    expect(weightsOf(forceArrows(stateWith({ spring: -20 * W }), CONFIG), "spring")).toBe(-6);
    expect(weightsOf(forceArrows(stateWith({}, { load: 9 }), CONFIG), "normal")).toBe(6);
  });

  test("una fuerza casi nula no dibuja flecha, salvo el peso", () => {
    const arrows = forceArrows(stateWith({ friction: -0.01 * W }, { load: 0.01 }), CONFIG);

    expect(arrows.map(arrow => arrow.id)).toEqual(["weight"]);
  });
});
