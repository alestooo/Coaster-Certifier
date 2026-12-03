/**
 * Lectura de v, g y N sobre una manija: en qué punto de la vía lee cada una,
 * con qué título (la letra y el nombre del punto) y qué renglones muestra
 * (los mismos de la sonda que sigue al cursor sobre la vía).
 */
import { nearestTrackPoint } from "./track-hit";
import { probeAt, probeLines } from "./probe";
import { stoppedByViolation } from "./run-status";
import type { Handle } from "./handles";
import type { ElementHandle } from "./track-edit";
import type { SimulationState, Track } from "./types";

export type PointHandle = Handle | ElementHandle;

export interface PointReading {
  title: string;
  /** Coordenada s del punto que se lee (m). */
  distance: number;
  lines: string[];
}

/** Lo que hace falta de una simulación: el historial y dónde terminó. */
export interface ReadableRun {
  history: readonly SimulationState[];
  final: SimulationState;
}

const isElementHandle = (handle: PointHandle): handle is ElementHandle => "kind" in handle;

function markerOf(track: Track, handle: PointHandle) {
  return handle.letter ? track.markers.find(marker => marker.label === handle.letter) : undefined;
}

function zoneOf(track: Track, handle: PointHandle) {
  if (!isElementHandle(handle) || (handle.kind !== "zoneStart" && handle.kind !== "zoneEnd")) return undefined;
  return track.zones.find(zone => zone.element === handle.index);
}

function isRadius(handle: PointHandle): handle is ElementHandle {
  return isElementHandle(handle) && (handle.kind === "loopRadius" || handle.kind === "hillRadius");
}

/** Coordenada s (m) del punto de la vía que representa la manija, dentro del trazado. */
export function handleDistance(track: Track, handle: PointHandle): number {
  return Math.min(track.totalLength, Math.max(0, rawDistance(track, handle)));
}

function rawDistance(track: Track, handle: PointHandle): number {
  if (!isElementHandle(handle)) {
    if (handle.id === "start" || handle.id === "speed") return 0;
    if (handle.id === "brakeEnd") return track.totalLength;
  }

  const marker = markerOf(track, handle);
  if (marker) return marker.distance;

  const zone = zoneOf(track, handle);
  if (zone && isElementHandle(handle)) return handle.kind === "zoneStart" ? zone.start : zone.end;

  // Un radio se lee en el punto que define (la cima del loop, la cresta), no donde está su manija.
  const point = isRadius(handle) && handle.anchor ? handle.anchor : handle;
  return nearestTrackPoint(track, point.x, point.y).distance;
}

/** «C · Cima del loop», «Lanzador 1 · entrada», «Rapidez inicial en A»… */
export function handleTitle(track: Track, handle: PointHandle): string {
  const marker = markerOf(track, handle);
  if (handle.letter && marker) return `${handle.letter} · ${marker.name}`;

  const zone = zoneOf(track, handle);
  if (zone && isElementHandle(handle)) return `${zone.name} · ${handle.kind === "zoneStart" ? "entrada" : "salida"}`;

  // El nombre accesible sin lo que hace el gesto («Cima del loop 2: altura del loop» → «Cima del loop 2»).
  return handle.name.split(":")[0];
}

/** Lectura de la simulación en el punto de la manija; más allá del corte, la misma frase que la sonda. */
export function pointReading(run: ReadableRun, track: Track, handle: PointHandle): PointReading {
  const distance = handleDistance(track, handle);
  const stopped = stoppedByViolation(run.final.status) && distance > run.final.distance;

  return { title: handleTitle(track, handle), distance, lines: probeLines(probeAt(run.history, track, distance), { stoppedByViolation: stopped }) };
}
