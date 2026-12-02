import { describe, test, expect } from "vitest";
import { CHART_IMAGE_SIZE, chartImageStyle } from "../src/ui/charts/image.js";

describe("gráficas como imagen", () => {
  test("el tamaño fijo es 1600 × 900", () => {
    expect(CHART_IMAGE_SIZE).toEqual({ width: 1600, height: 900 });
  });

  test("letra, título, trazo y margen proporcionales al ancho", () => {
    expect(chartImageStyle({ width: 1600, height: 900 })).toEqual({ font: 22, title: 30, line: 3, padding: 32 });
    expect(chartImageStyle({ width: 800, height: 450 })).toEqual({ font: 11, title: 15, line: 2, padding: 16 });
  });
});
