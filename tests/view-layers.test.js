import { describe, test, expect } from "vitest";
import {
  DEFAULT_VIEW_LAYERS,
  VIEW_LAYERS_STORAGE_KEY,
  VIEW_LAYER_ROWS,
  loadViewLayers,
  saveViewLayers,
  renderLayerOptions
} from "../src/lib/view-layers.ts";

/** Almacenamiento falso sobre un Map, como `localStorage`. */
function memoryStorage(initial = {}) {
  const values = new Map(Object.entries(initial));
  return {
    values,
    getItem: key => (values.has(key) ? values.get(key) : null),
    setItem: (key, value) => values.set(key, String(value))
  };
}

const ALL_OFF = { ribbon: false, sections: false, trail: false, forces: false, gauge: false, scenery: false };

describe("Capas de la vista", () => {
  test("por defecto: franja, tramos, estela y paisaje; sin flechas ni medidor", () => {
    expect(DEFAULT_VIEW_LAYERS).toEqual({ ribbon: true, sections: true, trail: true, forces: false, gauge: false, scenery: true });
    expect(Object.isFrozen(DEFAULT_VIEW_LAYERS)).toBe(true);
    expect(loadViewLayers(memoryStorage())).toEqual(DEFAULT_VIEW_LAYERS);
  });

  test("recuerda lo elegido", () => {
    // Arrange
    const storage = memoryStorage();
    const chosen = { ...DEFAULT_VIEW_LAYERS, ribbon: false, forces: true };

    // Act
    saveViewLayers(storage, chosen);

    // Assert
    expect(storage.values.has(VIEW_LAYERS_STORAGE_KEY)).toBe(true);
    expect(loadViewLayers(storage)).toEqual(chosen);
  });

  test("un valor guardado roto o ajeno no rompe la vista", () => {
    expect(loadViewLayers(memoryStorage({ [VIEW_LAYERS_STORAGE_KEY]: "{nope" }))).toEqual(DEFAULT_VIEW_LAYERS);
    expect(loadViewLayers(memoryStorage({ [VIEW_LAYERS_STORAGE_KEY]: "[1, 2]" }))).toEqual(DEFAULT_VIEW_LAYERS);

    const partial = loadViewLayers(memoryStorage({ [VIEW_LAYERS_STORAGE_KEY]: '{"ribbon":false,"forces":"sí","extra":1}' }));
    expect(partial).toEqual({ ...DEFAULT_VIEW_LAYERS, ribbon: false });
    expect(partial).not.toHaveProperty("extra");
  });

  test("sin almacenamiento o bloqueado", () => {
    const blocked = {
      getItem: () => {
        throw new Error("SecurityError");
      },
      setItem: () => {
        throw new Error("QuotaExceededError");
      }
    };

    expect(loadViewLayers(null)).toEqual(DEFAULT_VIEW_LAYERS);
    expect(loadViewLayers(blocked)).toEqual(DEFAULT_VIEW_LAYERS);
    expect(() => saveViewLayers(blocked, DEFAULT_VIEW_LAYERS)).not.toThrow();
    expect(() => saveViewLayers(null, DEFAULT_VIEW_LAYERS)).not.toThrow();
  });

  test("cada capa prende su dibujo", () => {
    expect(renderLayerOptions({ ...ALL_OFF, forces: true })).toEqual({ showTrail: false, showForces: true, showSections: false, showGauge: false, showScenery: false });
    expect(renderLayerOptions(DEFAULT_VIEW_LAYERS)).toEqual({ showTrail: true, showForces: false, showSections: true, showGauge: false, showScenery: true });
  });

  test("las filas siguen el orden del diseño", () => {
    expect(VIEW_LAYER_ROWS.map(row => row.label)).toEqual(["Franja de fuerza g", "Nombres de tramos", "Estela del tren", "Flechas de fuerzas", "Medidor de fuerza g", "Paisaje"]);
    expect(VIEW_LAYER_ROWS.map(row => row.key)).toEqual(["ribbon", "sections", "trail", "forces", "gauge", "scenery"]);
  });
});
