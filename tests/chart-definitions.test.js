import { describe, test, expect } from "vitest";
import { CHART_KINDS, chartDefinition, legendLabel } from "../src/ui/charts/definitions.js";

/** Caracteres que entran en el eje vertical de una gráfica de 150 px (la telemetría). */
const MAX_Y_TITLE_CHARS = 10;

describe("Títulos de los ejes de las gráficas", () => {
  test("el eje vertical lleva símbolo y unidad, y entra en una gráfica baja", () => {
    for (const kind of CHART_KINDS) {
      const { yTitle } = chartDefinition(kind.id);

      expect(yTitle, kind.id).toMatch(/\(.+\)$/);
      expect(yTitle.length, `${kind.id}: «${yTitle}»`).toBeLessThanOrEqual(MAX_Y_TITLE_CHARS);
    }
  });
});

import { resolveConfig } from "../src/physics/config.js";

/** Estado mínimo con energías en J. */
const STATE = { energies: { kinetic: 2500, gravitational: 1500, elastic: 500, mechanical: 4500, dissipated: 750 } };

describe("Gráficas dentro del sistema de diseño", () => {
  test("con siempre apoyado el límite inferior de fuerza g es 0 g", () => {
    const strict = resolveConfig({ contactModel: "strict" });
    const load = chartDefinition("load");

    expect(load.references(strict).map(line => line.value)).toEqual([strict.maxLoad, 0]);
    expect(load.references(strict).map(line => line.label)).toEqual(["+5,0 g", "0 g"]);
    expect(load.references({ ...strict, maxLoad: 4.5 }).map(line => line.label)[0]).toBe("+4,5 g");
    expect(load.band(strict)).toEqual({ from: 0, to: strict.maxLoad });
  });

  test("con ruedas anti-levantamiento el límite inferior es n_mín, con signo menos tipográfico", () => {
    const wheels = resolveConfig({ contactModel: "safety-wheels" });

    expect(chartDefinition("load").references(wheels).map(line => line.label)).toEqual(["+5,0 g", "−1,0 g"]);
    expect(chartDefinition("load").band(wheels)).toEqual({ from: wheels.minLoad, to: wheels.maxLoad });
  });

  test("las energías se grafican en kJ", () => {
    for (const kind of ["energy", "dissipated", "spring"]) {
      const definition = chartDefinition(kind);

      expect(definition.unit, kind).toBe("kJ");
      expect(definition.yTitle, kind).toMatch(/\(kJ\)$/);
      for (const series of definition.series) {
        expect(series.read(STATE), `${kind}.${series.key}`).toBeCloseTo(STATE.energies[series.key] / 1000, 9);
      }
    }
    expect(CHART_KINDS.filter(kind => kind.unit === "J")).toEqual([]);
  });

  test("una gráfica de una sola serie no lleva leyenda", () => {
    for (const kind of CHART_KINDS) {
      const definition = chartDefinition(kind.id);
      expect(definition.showLegend, kind.id).toBe(definition.series.length > 1);
    }
  });
});

import { customDefinition } from "../src/ui/charts/definitions.js";

describe("Gráfica personalizada", () => {
  test("la personalizada lleva el símbolo y la unidad de Y, una sola serie y sin leyenda", () => {
    const definition = customDefinition("speed", "height");
    expect(definition.yTitle).toBe("v (m/s)");
    expect(definition.unit).toBe("m/s");
    expect(definition.series).toHaveLength(1);
    expect(definition.showLegend).toBe(false);
  });

  test("con Y = n, la personalizada lleva los límites de fuerza g", () => {
    const config = resolveConfig({});
    expect(customDefinition("load", "distance").references(config)).toEqual(chartDefinition("load").references(config));
    expect(customDefinition("load", "distance").band(config)).toEqual(chartDefinition("load").band(config));
    expect(customDefinition("normal", "time").references(config)).toEqual(chartDefinition("normal").references(config));
    expect(customDefinition("speed", "time").references(config)).toEqual([]);
    expect(customDefinition("speed", "time").band(config)).toBeNull();
  });
});

describe("Leyendas de las tarjetas", () => {
  /** Caracteres de leyenda que entran en una fila de una tarjeta de ~340 px (cuatro columnas a 1440 px). */
  const MAX_SCREEN_LEGEND_CHARS = 48;

  test("en pantalla, la leyenda de cada gráfica entra en una fila; en la imagen, dice el nombre completo", () => {
    for (const kind of CHART_KINDS) {
      const { series, showLegend } = chartDefinition(kind.id);
      if (!showLegend) continue;

      const screen = series.map(item => legendLabel(item, true));
      expect(screen.join("").length, kind.id).toBeLessThanOrEqual(MAX_SCREEN_LEGEND_CHARS);
      expect(series.map(item => legendLabel(item, false)), kind.id).toEqual(series.map(item => item.label));
    }
  });

  test("ninguna leyenda muestra un guion bajo: las aceleraciones usan aₜ y aₙ", () => {
    for (const kind of CHART_KINDS) {
      for (const item of chartDefinition(kind.id).series) {
        expect(legendLabel(item, true), kind.id).not.toContain("_");
        expect(legendLabel(item, false), kind.id).not.toContain("_");
      }
    }
    expect(chartDefinition("acceleration").series.map(item => item.label)).toEqual(["Tangencial aₜ", "Normal aₙ (con signo)"]);
  });

  test("las energías se leen cortas en pantalla", () => {
    expect(chartDefinition("energy").series.map(item => legendLabel(item, true))).toEqual(["Cinética", "Potencial", "Elástica", "Mecánica"]);
  });
});
