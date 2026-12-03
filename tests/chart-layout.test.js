import { describe, test, expect } from "vitest";
import { chartColumns } from "../src/lib/chart-layout.ts";

describe("Grilla de gráficas", () => {
  test("cuatro columnas en un panel ancho, dos en uno mediano y una en el teléfono", () => {
    expect([1416, 960, 959, 520, 519, 366, 0].map(chartColumns)).toEqual([4, 4, 2, 2, 1, 1, 1]);
  });
});
