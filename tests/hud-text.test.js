import { describe, test, expect } from "vitest";
import { gaugeLimitTexts, gaugeRange } from "../src/ui/renderer/hud.js";
import { eventLabelText } from "../src/ui/renderer/track.js";

describe("Medidor de fuerza g del lienzo", () => {
  test("los límites se leen con los decimales de n_mín y n_máx y el signo tipográfico", () => {
    expect(gaugeLimitTexts({ minLoad: -1, maxLoad: 5 })).toEqual(["−1,0 g", "5,0 g"]);
    expect(gaugeLimitTexts({ minLoad: -0.5, maxLoad: 4.5 })).toEqual(["−0,5 g", "4,5 g"]);
  });
});

describe("Medidor de fuerza g con «siempre apoyado» (pendiente del bloque 8)", () => {
  test("rotula abajo el límite que aplica, 0 g, y no el n_mín oculto", () => {
    // Arrange
    const config = { contactModel: "strict", minLoad: -1, maxLoad: 5 };

    // Act
    const texts = gaugeLimitTexts(config);

    // Assert
    expect(texts).toEqual(["0 g", "5,0 g"]);
    expect(gaugeRange(config)).toEqual({ lower: 0, upper: 5 });
  });

  test("con ruedas anti-levantamiento sigue usando n_mín", () => {
    expect(gaugeRange({ contactModel: "wheels", minLoad: -1, maxLoad: 5 })).toEqual({ lower: -1, upper: 5 });
  });
});

describe("Etiqueta del evento en el lienzo (pendiente del bloque 8)", () => {
  test("el tiempo va con coma y un decimal", () => {
    expect(eventLabelText({ code: "max-load", condition: "n ≤ n_máx", time: 12.345 })).toBe("Fuerza g excesiva · t = 12,3 s");
  });

  test("los lanzadores y los frenos de ajuste tienen su texto, sin guiones bajos", () => {
    expect(eventLabelText({ code: "launch", condition: "a_lanz ≤ a_máx", time: 3 })).toBe("Lanzamiento demasiado brusco · t = 3,0 s");
    expect(eventLabelText({ code: "trim", condition: "Desaceleración ≤ 1 g", time: 8.04 })).toBe("Frenos de ajuste demasiado fuertes · t = 8,0 s");
  });

  test("un código desconocido no muestra la condición cruda", () => {
    const text = eventLabelText({ code: "nuevo", condition: "x_máx ≥ y_mín", time: 1 });

    expect(text).not.toMatch(/_/);
    expect(text).toBe("Incumplimiento · t = 1,0 s");
  });
});
