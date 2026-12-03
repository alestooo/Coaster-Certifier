import { describe, test, expect } from "vitest";
import { stepOf, valueDecimals, formatValue, formatStepped } from "../src/lib/value-format.ts";
import { POSITION } from "../src/lib/element-values.ts";

describe("value-format: cada valor con los decimales del paso de su campo", () => {
  test("los decimales salen del paso del campo o del valor del elemento", () => {
    expect(valueDecimals("initialHeight")).toBe(1);
    expect(valueDecimals("loopTopRadius")).toBe(2);
    expect(valueDecimals("brakingLength")).toBe(0);
    expect(valueDecimals("friction")).toBe(3);
    expect(valueDecimals("hillCrestRadius")).toBe(0);
    expect(valueDecimals("boosterPower")).toBe(0);
    expect(stepOf("trackWidth")).toBeGreaterThan(0);
  });

  test("un valor sin paso conocido usa 2 decimales", () => {
    expect(stepOf("desconocido")).toBeUndefined();
    expect(valueDecimals("desconocido")).toBe(2);
  });

  test("formatValue escribe la unidad del campo y el signo menos tipográfico", () => {
    expect(formatValue("maxLoad", 5)).toBe("5,0 g");
    expect(formatValue("minLoad", -1)).toBe("−1,0 g");
    expect(formatValue("brakingLength", 30)).toBe("30 m");
    expect(formatValue("initialHeight", 30.5)).toBe("30,5 m");
    expect(formatValue("friction", 0.02)).toBe("0,020");
    expect(formatValue("maxLoad", 5, "")).toBe("5,0");
  });

  test("formatStepped usa el paso y la unidad que recibe", () => {
    expect(formatStepped(5.25, { step: 0.25, unit: "m" })).toBe("5,25 m");
    expect(formatStepped(20, { step: 1 })).toBe("20");
  });
});

describe("Un valor fuera del paso se lee igual en todos lados (como en su campo)", () => {
  test("se muestran los decimales que tiene; uno en el paso, los del paso", () => {
    expect(formatValue("brakingLength", 43.48)).toBe("43,48 m");
    expect(formatValue("brakingLength", 43)).toBe("43 m");
    expect(formatValue("initialHeight", 30.25)).toBe("30,25 m");
    expect(formatValue("initialHeight", 30)).toBe("30,0 m");
    expect(formatStepped(127.225, POSITION)).toBe("127,225 m");
    expect(valueDecimals("initialHeight", 30.25)).toBe(2);
    expect(valueDecimals("initialHeight")).toBe(1);
  });
});
