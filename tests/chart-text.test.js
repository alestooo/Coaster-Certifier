import { describe, test, expect } from "vitest";
import { chartAriaLabel, customChartAriaLabel } from "../src/lib/chart-text.ts";

describe("Textos de las gráficas", () => {
  test("la gráfica se describe con su magnitud y el tramo que muestra", () => {
    const history = [
      { time: 0, distance: 0 },
      { time: 12.3, distance: 210.04 },
      { time: 24.6, distance: 425.2 }
    ];

    expect(chartAriaLabel("Rapidez", "time", history)).toBe("Rapidez en función del tiempo, de 0 a 24,6 s");
    expect(chartAriaLabel("Rapidez", "distance", history)).toBe("Rapidez del recorrido, de 0 a 425,2 m");
    expect(chartAriaLabel("Rapidez", "time", [])).toBe("Rapidez en función del tiempo");
  });

  test("la personalizada se describe con su título y el rango de su eje X", () => {
    const history = [{ position: { y: 12.04 } }, { position: { y: 0.5 } }, { position: { y: 31.26 } }];
    const height = { unit: "m", read: state => state.position.y };

    expect(customChartAriaLabel("Rapidez vs. altura", height, history)).toBe("Rapidez vs. altura, de 0,5 a 31,3 m");
    expect(customChartAriaLabel("Rapidez vs. altura", height, [])).toBe("Rapidez vs. altura");
  });
});
