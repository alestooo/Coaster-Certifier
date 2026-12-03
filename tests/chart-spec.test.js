import { describe, test, expect } from "vitest";
import { chartSpecs, specTitle, specFileId, chartHead, plotAxes, DEFAULT_CHART_VIEW } from "../src/ui/charts/chart-spec.js";

describe("Especificaciones de las gráficas del panel", () => {
  test("la vista da ocho gráficas: las siete con su eje y la personalizada al final", () => {
    const specs = chartSpecs({ xAxis: "distance", custom: { y: "speed", x: "height" } });
    expect(specs).toHaveLength(8);
    expect(specs.slice(0, 7).every(spec => spec.xAxis === "distance")).toBe(true);
    expect(specs[7]).toEqual({ kind: "custom", custom: { y: "speed", x: "height" } });
  });

  test("cambiar la personalizada no rehace las siete fijas: son las mismas especificaciones", () => {
    // Arrange
    const before = chartSpecs({ xAxis: "time", custom: { y: "height", x: "time" } });

    // Act
    const after = chartSpecs({ xAxis: "time", custom: { y: "speed", x: "time" } });

    // Assert
    for (let index = 0; index < 7; index++) expect(after[index]).toBe(before[index]);
    expect(after[7]).not.toBe(before[7]);
    expect(chartSpecs({ xAxis: "distance", custom: { y: "speed", x: "time" } })[0]).not.toBe(before[0]);
  });

  test("la personalizada por defecto es la altura en función del tiempo", () => {
    expect(specTitle(chartSpecs(DEFAULT_CHART_VIEW)[7])).toBe("Altura vs. tiempo");
  });

  test("título y nombre de archivo de cada gráfica", () => {
    expect(specTitle({ kind: "load", xAxis: "time" })).toBe("Fuerza g");
    expect(specFileId({ kind: "load", xAxis: "time" })).toBe("load");
    expect(specFileId({ kind: "custom", custom: { y: "tangentialAcceleration", x: "distance" } })).toBe("personalizada-tangentialacceleration-vs-distance");
  });

  test("el cabezal es una columna sobre t o s, y un punto con cualquier otro eje X", () => {
    const state = { time: 4, distance: 30, speed: 12, position: { x: 25, y: 8 } };
    expect(chartHead({ kind: "speed", xAxis: "distance" }, state)).toEqual({ column: 30 });
    expect(chartHead({ kind: "custom", custom: { y: "height", x: "time" } }, state)).toEqual({ column: 4 });
    expect(chartHead({ kind: "custom", custom: { y: "speed", x: "height" } }, state)).toEqual({ point: { x: 8, y: 12 } });
    expect(chartHead({ kind: "speed", xAxis: "time" }, null)).toBeNull();
  });

  test("los ejes de una gráfica: el recorrido marca A–F solo con X = t o s", () => {
    expect(plotAxes({ kind: "load", xAxis: "distance" }).trackAxis).toBe("distance");
    expect(plotAxes({ kind: "load" }).trackAxis).toBe("time");
    expect(plotAxes({ kind: "custom", custom: { y: "speed", x: "height" } }).trackAxis).toBeNull();
    expect(plotAxes({ kind: "custom", custom: { y: "speed", x: "height" } }).x.id).toBe("height");
  });
});
