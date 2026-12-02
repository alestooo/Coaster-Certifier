import { describe, test, expect } from "vitest";
import { timeLabel, timelineValueText } from "../src/lib/playback-text.ts";

describe("Textos de la reproducción", () => {
  test("con recorrido auditado, el cabezal y la duración con coma", () => {
    expect(timeLabel({ ready: true, auditStatus: "ready", time: 12.34, duration: 24.6 })).toBe("t = 12,3 / 24,6 s");
    expect(timeLabel({ ready: true, auditStatus: "ready", time: 120, duration: 120 })).toBe("t = 120,0 / 120,0 s");
  });

  test("mientras se audita el diseño", () => {
    expect(timeLabel({ ready: false, auditStatus: "working", time: 0, duration: 0 })).toBe("Auditando…");
  });

  test("sin recorrido auditado", () => {
    expect(timeLabel({ ready: false, auditStatus: "error", time: 0, duration: 0 })).toBe("Sin recorrido auditado");
    expect(timeLabel({ ready: false, auditStatus: "idle", time: 0, duration: 0 })).toBe("Sin recorrido auditado");
  });

  test("la línea de tiempo se lee en segundos", () => {
    expect(timelineValueText(12.34, 24.6)).toBe("12,3 s de 24,6 s");
  });
});
