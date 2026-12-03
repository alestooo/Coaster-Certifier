import { describe, test, expect } from "vitest";
import { stationSubtitles, fittingText } from "../src/ui/renderer/station.js";

describe("Cartel de la estación (pendiente 111)", () => {
  test("los frenos se leen como en sus campos: d_f fuera del paso con sus decimales", () => {
    // Arrange
    const config = { brakeMode: "station", brakingLength: 43.48, brakeDeceleration: 6 };

    // Act
    const [full, short, bare] = stationSubtitles(config);

    // Assert
    expect(full).toBe("Frenos · 43,48 m · 6,0 m/s²");
    expect(short).toBe("Frenos · 43,48 m");
    expect(bare).toBe("Frenos");
  });

  test("el resorte dice k y x_máx con la regla de sus campos, sin guiones bajos", () => {
    const [full, short, bare] = stationSubtitles({ brakeMode: "spring", springConstant: 1500, maxCompression: 1.5 });

    expect(full).toMatch(/^Resorte · 1\s?500 N\/m · hasta 1,5 m$/);
    expect(short).toMatch(/^Resorte · 1\s?500 N\/m$/);
    expect(bare).toBe("Resorte");
    expect(full).not.toMatch(/_|\./);
  });

  test("en una zona corta se elige el texto más largo que entra, o ninguno", () => {
    // Arrange: cada carácter mide 1 px
    const measure = text => text.length;
    const texts = ["Frenos · 43,48 m · 6,0 m/s²", "Frenos · 43,48 m", "Frenos"];

    // Act + Assert
    expect(fittingText(texts, 100, measure)).toBe(texts[0]);
    expect(fittingText(texts, 20, measure)).toBe(texts[1]);
    expect(fittingText(texts, 6, measure)).toBe(texts[2]);
    expect(fittingText(texts, 5, measure)).toBeNull();
  });
});
