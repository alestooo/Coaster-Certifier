import { describe, test, expect } from "vitest";
import { chartColumns, telemetryHeightLimits, loadTelemetryHeight, saveTelemetryHeight, TELEMETRY_HEIGHT_STORAGE_KEY } from "../src/lib/chart-layout.ts";

describe("Grilla de gráficas", () => {
  test("cuatro columnas en un panel ancho, dos en uno mediano y una en el teléfono", () => {
    expect([1416, 960, 959, 520, 519, 366, 0].map(chartColumns)).toEqual([4, 4, 2, 2, 1, 1, 1]);
  });
});

describe("Alto del panel de gráficas", () => {
  test("el alto va de 200 px al 65 % de la ventana, y nunca el máximo bajo el mínimo", () => {
    expect(telemetryHeightLimits(900)).toEqual({ min: 200, max: 585 });
    expect(telemetryHeightLimits(250)).toEqual({ min: 200, max: 200 });
  });

  test("un alto guardado inválido es el de por defecto (null)", () => {
    const storage = value => ({ getItem: () => value });

    expect(loadTelemetryHeight(storage("420"))).toBe(420);
    for (const bad of ["abc", "-5", "0", "", null, "Infinity"]) expect(loadTelemetryHeight(storage(bad))).toBeNull();
    expect(loadTelemetryHeight(null)).toBeNull();
    expect(
      loadTelemetryHeight({
        getItem: () => {
          throw new Error("bloqueado");
        }
      })
    ).toBeNull();
  });

  test("guardar escribe el alto redondeado en su clave y nunca lanza", () => {
    const saved = new Map();

    saveTelemetryHeight({ setItem: (key, value) => saved.set(key, value) }, 412.6);

    expect(saved.get(TELEMETRY_HEIGHT_STORAGE_KEY)).toBe("413");
    expect(TELEMETRY_HEIGHT_STORAGE_KEY).toBe("coaster-certifier:graficas-alto");
    expect(() =>
      saveTelemetryHeight(
        {
          setItem: () => {
            throw new Error("lleno");
          }
        },
        400
      )
    ).not.toThrow();
    expect(() => saveTelemetryHeight(null, 400)).not.toThrow();
  });
});
