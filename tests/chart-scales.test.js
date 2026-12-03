import { describe, test, expect } from "vitest";
import { runSimulation, resolveConfig, mergeConfigPatch } from "../src/physics/index.js";
import { mapTemplate } from "../src/game/maps.ts";
import { createPhysicsChart, updatePhysicsChart, setChartHead } from "../src/ui/charts/physicsChart.js";
import { chartDefinition } from "../src/ui/charts/definitions.js";
import { magnitude } from "../src/ui/charts/magnitudes.js";

/** Un lienzo falso: Chart.js calcula escalas sin dibujar de verdad. */
function fakeCanvas() {
  const canvas = { width: 800, height: 400, style: {}, dataset: {} };
  const context = new Proxy(
    {},
    {
      get: (target, key) => (key in target ? target[key] : key === "measureText" ? () => ({ width: 10 }) : key === "canvas" ? canvas : () => {}),
      set: (target, key, value) => {
        target[key] = value;
        return true;
      }
    }
  );
  canvas.getContext = () => context;
  return canvas;
}

/** El recorrido de un trazado de la plantilla. */
function runOf(mapId) {
  const config = resolveConfig(mergeConfigPatch(resolveConfig({}), { ...mapTemplate(mapId), mapId }));
  return { config, history: runSimulation(config).history };
}

/** La personalizada con esas magnitudes, ya dibujada con el recorrido. */
function customChart(run, y, x) {
  const chart = createPhysicsChart(fakeCanvas(), "custom", { style: { font: 12, title: 14, padding: 10, line: 2 } });
  updatePhysicsChart(chart, run.history, { kind: "custom", custom: { y, x }, config: run.config });
  return chart;
}

const extent = values => [Math.min(...values), Math.max(...values)];

describe("Escalas de la gráfica personalizada", () => {
  test("el eje X abarca todos los valores, aunque la magnitud vaya y vuelva", () => {
    for (const mapId of ["reference", "slope"]) {
      const run = runOf(mapId);
      for (const x of ["speed", "height", "tangentialAcceleration", "normalAcceleration", "load", "normal", "kinetic"]) {
        const chart = customChart(run, "height", x);
        const [min, max] = extent(run.history.map(magnitude(x).read));

        expect(chart.scales.x.min, `${mapId}: X = ${x}`).toBeLessThanOrEqual(min);
        expect(chart.scales.x.max, `${mapId}: X = ${x}`).toBeGreaterThanOrEqual(max);
      }
    }
  });

  test("al volver a X = t, el eje no conserva el rango de la magnitud anterior", () => {
    const run = runOf("reference");
    const chart = customChart(run, "height", "normal");
    updatePhysicsChart(chart, run.history, { kind: "custom", custom: { y: "height", x: "time" }, config: run.config });
    const duration = run.history[run.history.length - 1].time;

    expect(chart.scales.x.min).toBe(0);
    expect(chart.scales.x.max).toBeGreaterThanOrEqual(duration);
    expect(chart.scales.x.max).toBeLessThan(duration * 1.25);
  });

  test("con Y = n o N, se ven los mismos límites que en su gráfica fija", () => {
    const run = runOf("slope");
    for (const y of ["load", "normal"]) {
      const chart = customChart(run, y, "time");
      for (const line of chartDefinition(y).references(run.config)) {
        expect(chart.scales.y.min, `Y = ${y}: ${line.label}`).toBeLessThanOrEqual(line.value);
        expect(chart.scales.y.max, `Y = ${y}: ${line.label}`).toBeGreaterThanOrEqual(line.value);
      }
    }
  });

  test("el punto del cabezal no se dibuja fuera del área de la gráfica", () => {
    const run = runOf("reference");
    const chart = customChart(run, "height", "speed");
    const arcs = [];
    chart.ctx.arc = (x, y) => arcs.push({ x, y });
    const inside = { x: 10, y: 10 };
    const outside = { x: 1000, y: 10 };

    setChartHead(chart, { point: inside });
    const drawnInside = arcs.length;
    arcs.length = 0;
    setChartHead(chart, { point: outside });

    expect(drawnInside).toBeGreaterThan(0);
    const { left, right } = chart.chartArea;
    expect(arcs.filter(arc => arc.x < left - 1 || arc.x > right + 1)).toEqual([]);
  });
});

