import { describe, test, expect } from "vitest";
import { buildTrack, resolveConfig, runSimulation, findScenario } from "../src/physics/index.js";
import { elementHandles } from "../src/lib/track-edit.ts";
import { pointLegend, letterName } from "../src/lib/point-legend.ts";

const custom = () => resolveConfig({ mapId: "custom" });

describe("Todo punto de la pista es un punto con nombre", () => {
  test("los puntos comunes (sin loop ni cresta) llevan su marcador, con el número del elemento", () => {
    // Personalizado: A, punto en un valle (2), punto cresta (3 → D), punto en un valle (4), E, F.
    const track = buildTrack(custom());

    expect(track.markers.map(marker => marker.label)).toEqual(["A", "P2", "D", "P4", "E", "F"]);
    const p2 = track.markers.find(marker => marker.label === "P2");
    expect(p2).toMatchObject({ role: "point", element: 1, name: "Punto del trazado" });
    const node = track.nodes.find(item => item.element === 1);
    expect(p2.distance).toBeGreaterThan(0);
    expect(track.markers.find(marker => marker.label === "A").distance).toBe(0);
    expect(node).toBeDefined();
  });

  test("los marcadores de siempre no cambian: el anexo sigue con A–F", () => {
    expect(buildTrack(resolveConfig({ mapId: "reference" })).markers.map(marker => marker.label)).toEqual(["A", "B", "C", "D", "E", "F"]);
  });

  test("la manija de un punto común muestra su insignia, como las de A–F", () => {
    const config = custom();

    const handles = elementHandles(buildTrack(config), config).filter(handle => handle.kind === "point");

    expect(handles.map(handle => handle.letter)).toEqual(["P2", "D", "P4"]);
  });

  test("la leyenda incluye los puntos del trazado, con su nota cuando no hay", () => {
    const withPoints = pointLegend(buildTrack(custom()));
    const annex = pointLegend(buildTrack(resolveConfig({ mapId: "reference" })));

    expect(withPoints.map(item => item.letter)).toEqual(["A", "B", "C", "D", "P", "E", "F"]);
    expect(withPoints.find(item => item.letter === "P")).toMatchObject({ present: true });
    expect(annex.find(item => item.letter === "P")).toMatchObject({ present: false, note: "este trazado no tiene puntos de paso" });
    expect(letterName("P4")).toBe("Punto del trazado (valle o punto de paso)");
  });

  test("el informe y las gráficas reciben los puntos comunes con su rapidez y fuerza g", () => {
    const run = runSimulation(custom());

    const p4 = run.verdict.summary.criticalPoints.find(point => point.label === "P4");

    expect(p4.reached).toBe(true);
    expect(p4.speed).toBeGreaterThan(0);
    expect(Number.isFinite(p4.load)).toBe(true);
  });

  test("el CSV y el dictamen del anexo no cambian (no tiene puntos comunes)", () => {
    const run = runSimulation(resolveConfig(findScenario("certification").config));

    expect(run.verdict.summary.criticalPoints.map(point => point.label)).toEqual(["A", "B", "C", "D", "E", "F"]);
  });
});
