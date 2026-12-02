import { describe, test, expect, beforeEach } from "vitest";
import { runSimulation, resolveConfig, findScenario } from "../src/physics/index.js";
import { Playback, PLAYBACK_SPEEDS, MAX_FRAME_S } from "../src/lib/playback.svelte.ts";

const run = runSimulation(resolveConfig(findScenario("certification").config));
const SAMPLE_S = 0.02;
const DURATION_S = 10;

/** Fuente sintética: de 0 a 10 s cada 0,02 s, el tren avanzando 1 m por segundo. */
const source = {
  track: run.track,
  history: Array.from({ length: Math.round(DURATION_S / SAMPLE_S) + 1 }, (_, index) => ({
    ...run.history[0],
    time: index * SAMPLE_S,
    distance: index * SAMPLE_S
  }))
};

describe("Reproductor del recorrido auditado", () => {
  let playback;

  beforeEach(() => {
    playback = new Playback(() => source);
  });

  test("las velocidades y el cuadro más largo son los de siempre", () => {
    expect(PLAYBACK_SPEEDS).toEqual([0.25, 0.5, 1, 2, 4]);
    expect(MAX_FRAME_S).toBe(0.05);
  });

  test("un cuadro se acota a 0,05 s: tick(0,5) a 2× avanza 0,1 s", () => {
    playback.speed = 2;
    playback.play();
    playback.tick(0.5);

    expect(playback.time).toBeCloseTo(0.1, 12);
    expect(playback.viewState.time).toBeCloseTo(0.1, 12);
    expect(playback.viewState.distance).toBeCloseTo(0.1, 12);
  });

  test("al llegar al final se detiene y cuenta un final", () => {
    playback.speed = 4;
    playback.play();
    for (let frame = 0; frame < 100; frame++) playback.tick(MAX_FRAME_S);

    expect(playback.time).toBe(DURATION_S);
    expect(playback.playing).toBe(false);
    expect(playback.atEnd).toBe(true);
    expect(playback.endings).toBe(1);
  });

  test("play() al final vuelve a A y reproduce («Repetir»)", () => {
    playback.toEnd();
    playback.play();

    expect(playback.time).toBe(0);
    expect(playback.playing).toBe(true);
  });

  test("seek conserva la reproducción; pasado el final va al final, pausa y cuenta un final", () => {
    playback.play();
    playback.seek(4);

    expect(playback.time).toBe(4);
    expect(playback.playing).toBe(true);

    playback.seek(99);

    expect(playback.time).toBe(DURATION_S);
    expect(playback.playing).toBe(false);
    expect(playback.endings).toBe(1);

    playback.seek(-3);
    expect(playback.time).toBe(0);
  });

  test("toStart() conserva la reproducción y toEnd() pausa; llegar otra vez al final cuenta otro", () => {
    playback.play();
    playback.tick(MAX_FRAME_S);
    playback.toStart();

    expect(playback.time).toBe(0);
    expect(playback.playing).toBe(true);

    playback.toEnd();
    expect(playback.playing).toBe(false);
    expect(playback.endings).toBe(1);

    playback.toEnd();
    expect(playback.endings).toBe(1);

    playback.seek(3);
    playback.toEnd();
    expect(playback.endings).toBe(2);
  });

  test("toggle alterna, y reset vuelve a A en pausa", () => {
    playback.toggle();
    expect(playback.playing).toBe(true);
    playback.tick(MAX_FRAME_S);
    playback.toggle();
    expect(playback.playing).toBe(false);

    playback.play();
    playback.reset();
    expect(playback.time).toBe(0);
    expect(playback.playing).toBe(false);
  });

  test("en pausa, tick no avanza", () => {
    playback.tick(MAX_FRAME_S);

    expect(playback.time).toBe(0);
  });

  test("sin fuente no está listo, play() no hace nada y no hay estado que mostrar", () => {
    const empty = new Playback(() => null);
    empty.play();
    empty.tick(MAX_FRAME_S);

    expect(empty.ready).toBe(false);
    expect(empty.playing).toBe(false);
    expect(empty.time).toBe(0);
    expect(empty.duration).toBe(0);
    expect(empty.viewState).toBeNull();
  });
});
