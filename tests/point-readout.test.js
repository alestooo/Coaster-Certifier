import { describe, test, expect } from "vitest";
import { buildTrack, resolveConfig, runSimulation, findScenario } from "../src/physics/index.js";
import { handlesFor } from "../src/lib/handles.ts";
import { elementHandles, insertAfter } from "../src/lib/track-edit.ts";
import { probeAt, probeLines } from "../src/lib/probe.ts";
import { handleDistance, handleTitle, pointReading } from "../src/lib/point-readout.ts";

const annex = () => resolveConfig({ mapId: "reference" });

/** Todas las manijas de un diseño: las principales (A, v₀, F) y las de cada elemento. */
function allHandles(config) {
  const track = buildTrack(config);
  return { track, handles: [...handlesFor(track, config), ...elementHandles(track, config)] };
}

const markerDistance = (track, label) => track.markers.find(marker => marker.label === label).distance;
const byLetter = (handles, letter) => handles.find(handle => handle.letter === letter);

/** El anexo con un lanzador al principio y unos frenos de ajuste antes del final. */
function annexWithZones() {
  const config = annex();
  const withBooster = insertAfter(config, 0, "booster");
  if ("error" in withBooster) throw new Error(withBooster.error);
  const boosted = resolveConfig({ ...config, track: withBooster.track });
  const withTrim = insertAfter(boosted, boosted.track.length - 2, "trim");
  if ("error" in withTrim) throw new Error(withTrim.error);
  return resolveConfig({ ...boosted, track: withTrim.track });
}

describe("Lectura sobre las manijas", () => {
  test("cada manija lee en su punto de la vía", () => {
    // Arrange
    const { track, handles } = allHandles(annex());
    const byId = id => handles.find(handle => handle.id === id);

    // Assert
    expect(handleDistance(track, byId("start"))).toBe(0);
    expect(handleDistance(track, byId("speed"))).toBe(0);
    expect(handleDistance(track, byId("brakeEnd"))).toBe(track.totalLength);
    for (const letter of ["B", "C", "D", "E"]) {
      expect(handleDistance(track, byLetter(handles, letter)), letter).toBeCloseTo(markerDistance(track, letter), 9);
    }
    const loopRadius = handles.find(handle => handle.kind === "loopRadius");
    const hillRadius = handles.find(handle => handle.kind === "hillRadius");
    expect(Math.abs(handleDistance(track, loopRadius) - markerDistance(track, "C"))).toBeLessThanOrEqual(0.05);
    expect(Math.abs(handleDistance(track, hillRadius) - markerDistance(track, "D"))).toBeLessThanOrEqual(0.05);
  });

  test("las manijas de un lanzador y de unos frenos de ajuste leen en la entrada y la salida de su zona", () => {
    const { track, handles } = allHandles(annexWithZones());
    const zoneHandles = handles.filter(handle => handle.kind === "zoneStart" || handle.kind === "zoneEnd");

    expect(zoneHandles).toHaveLength(4);
    for (const handle of zoneHandles) {
      const zone = track.zones.find(candidate => candidate.element === handle.index);
      const expected = handle.kind === "zoneStart" ? zone.start : zone.end;
      expect(handleDistance(track, handle), handle.id).toBeCloseTo(expected, 9);
    }
  });

  test("el título es la letra y el nombre del punto", () => {
    // Arrange
    const { track, handles } = allHandles(annexWithZones());
    const custom = allHandles(resolveConfig({ mapId: "custom" }));
    const boosterStart = handles.find(handle => handle.kind === "zoneStart" && track.zones.find(zone => zone.element === handle.index)?.kind === "booster");
    const boosterEnd = handles.find(handle => handle.kind === "zoneEnd" && handle.index === boosterStart.index);

    // Assert
    expect(handleTitle(track, byLetter(handles, "A"))).toBe("A · Inicio del recorrido");
    expect(handleTitle(track, byLetter(handles, "B"))).toBe("B · Entrada al loop");
    expect(handleTitle(track, byLetter(handles, "C"))).toBe("C · Cima del loop");
    expect(handleTitle(track, byLetter(handles, "E"))).toBe("E · Inicio del frenado");
    expect(handleTitle(track, byLetter(handles, "F"))).toBe("F · Fin de la zona de frenado");
    expect(handleTitle(custom.track, byLetter(custom.handles, "P2"))).toBe("P2 · Punto del trazado");
    expect(handleTitle(track, handles.find(handle => handle.id === "speed"))).toBe("Rapidez inicial en A");
    expect(handleTitle(track, boosterStart)).toBe("Lanzador 1 · entrada");
    expect(handleTitle(track, boosterEnd)).toBe("Lanzador 1 · salida");
    expect(handleTitle(track, handles.find(handle => handle.kind === "loopRadius"))).toBe("Radio en la cima del loop");
  });

  test("la lectura es la de la sonda en ese punto", () => {
    // Arrange
    const config = annex();
    const run = runSimulation(config);
    const { track, handles } = allHandles(config);
    const b = byLetter(handles, "B");

    // Act
    const reading = pointReading(run, track, b);

    // Assert
    expect(reading.title).toBe("B · Entrada al loop");
    expect(reading.distance).toBeCloseTo(markerDistance(track, "B"), 9);
    expect(reading.lines).toEqual(probeLines(probeAt(run.history, track, markerDistance(track, "B"))));
  });

  test("más allá del corte, la misma frase que sobre la vía", () => {
    // Arrange
    const contact = resolveConfig(findScenario("loop-contact").config);
    const stall = resolveConfig(findScenario("stall").config);
    const contactHandles = allHandles(contact);
    const stallHandles = allHandles(stall);

    // Act
    const afterViolation = pointReading(runSimulation(contact), contactHandles.track, byLetter(contactHandles.handles, "E"));
    const beyondStall = pointReading(runSimulation(stall), stallHandles.track, byLetter(stallHandles.handles, "F"));

    // Assert
    expect(afterViolation.lines).toEqual(["La simulación se detuvo en el primer incumplimiento, antes de este punto"]);
    expect(beyondStall.lines).toEqual(["El tren no llega hasta aquí"]);
  });
});
