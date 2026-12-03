import { describe, test, expect } from "vitest";
import { MAGNITUDES, magnitude, isTrackAxis, axisTitle } from "../src/ui/charts/magnitudes.js";
import { simulate } from "./helpers.js";

describe("Magnitudes que se pueden graficar", () => {
  test("hay trece magnitudes, con símbolo, nombre y unidad", () => {
    expect(MAGNITUDES.map(item => item.symbol)).toEqual(["t", "s", "x", "y", "v", "a_t", "a_n", "n", "N", "E_c", "E_p", "E_m", "E_dis"]);
    expect(new Set(MAGNITUDES.map(item => item.id)).size).toBe(13);
    for (const item of MAGNITUDES) {
      expect(item.label, item.id).not.toBe("");
      expect(item.unit, item.id).not.toBe("");
    }
  });

  test("cada magnitud lee su valor del estado, con las energías en kJ", () => {
    const state = simulate({}).history[40];
    expect(magnitude("height").read(state)).toBe(state.position.y);
    expect(magnitude("positionX").read(state)).toBe(state.position.x);
    expect(magnitude("normal").read(state)).toBe(state.forces.normal);
    expect(magnitude("load").read(state)).toBe(state.load);
    expect(magnitude("mechanical").read(state)).toBeCloseTo(state.energies.mechanical / 1000);
    expect(magnitude("dissipated").read(state)).toBeCloseTo(state.energies.dissipated / 1000);
  });

  test("solo el tiempo y la posición sobre la vía son ejes del recorrido", () => {
    expect(MAGNITUDES.filter(item => isTrackAxis(item.id)).map(item => item.id)).toEqual(["time", "distance"]);
  });

  test("los títulos de eje del tiempo y la posición no cambian; los demás llevan nombre, símbolo y unidad", () => {
    expect(axisTitle("time")).toBe("Tiempo (s)");
    expect(axisTitle("distance")).toBe("Posición s (m)");
    expect(axisTitle("height")).toBe("Altura y (m)");
    expect(axisTitle("speed")).toBe("Rapidez v (m/s)");
  });

  test("un símbolo con subíndice no va en el título del eje (el lienzo no tiene subíndices): basta el nombre", () => {
    expect(axisTitle("tangentialAcceleration")).toBe("Aceleración tangencial (m/s²)");
    expect(axisTitle("dissipated")).toBe("Energía disipada (kJ)");
    for (const item of MAGNITUDES) expect(axisTitle(item.id), item.id).not.toContain("_");
  });

  test("un id desconocido es el tiempo", () => {
    expect(magnitude("nada").id).toBe("time");
  });
});
