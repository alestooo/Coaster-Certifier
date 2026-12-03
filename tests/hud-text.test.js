import { describe, test, expect } from "vitest";
import { gaugeLimitTexts } from "../src/ui/renderer/hud.js";

describe("Medidor de fuerza g del lienzo", () => {
  test("los límites se leen con los decimales de n_mín y n_máx y el signo tipográfico", () => {
    expect(gaugeLimitTexts({ minLoad: -1, maxLoad: 5 })).toEqual(["−1,0 g", "5,0 g"]);
    expect(gaugeLimitTexts({ minLoad: -0.5, maxLoad: 4.5 })).toEqual(["−0,5 g", "4,5 g"]);
  });
});
