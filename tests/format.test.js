import { describe, test, expect } from "vitest";
import { parseDecimal, formatNumber, formatSpeed, formatEnergy, symbolParts, formatScientific } from "../src/ui/format.ts";
import { fmt } from "../src/ui/renderer/draw.js";
import { formatNumber as chartNumber } from "../src/ui/charts/physicsChart.js";

describe("Formato numérico, unidades y símbolos", () => {
  test("parseDecimal acepta coma y punto y rechaza lo ilegible", () => {
    expect(parseDecimal("3,5")).toBe(3.5);
    expect(parseDecimal("3.5")).toBe(3.5);
    expect(parseDecimal(" 12 ")).toBe(12);
    expect(parseDecimal("−2,25")).toBe(-2.25);
    expect(parseDecimal("-0")).toBe(0);
    expect(parseDecimal(",5")).toBe(0.5);
    expect(parseDecimal("")).toBeNull();
    expect(parseDecimal("abc")).toBeNull();
    expect(parseDecimal("1e3")).toBeNull();
    expect(parseDecimal("1,2,3")).toBeNull();
    expect(parseDecimal("-")).toBeNull();
  });

  test("formatSpeed da m/s como dato principal y km/h como secundario", () => {
    expect(formatSpeed(19.51)).toEqual({ main: "19,5 m/s", secondary: "70 km/h" });
  });

  test("formatEnergy sin valor da «—» solo, como las demás lecturas", () => {
    expect(formatEnergy(null)).toBe("—");
    expect(formatEnergy(undefined)).toBe("—");
  });

  test("formatEnergy expresa las energías en kJ", () => {
    expect(formatEnergy(114188)).toBe("114,2 kJ");
    expect(formatEnergy(500, 2)).toBe("0,50 kJ");
  });

  test("symbolParts separa el subíndice del anexo", () => {
    expect(symbolParts("h_L")).toEqual({ base: "h", sub: "L" });
    expect(symbolParts("ρ_c")).toEqual({ base: "ρ", sub: "c" });
    expect(symbolParts("x_máx")).toEqual({ base: "x", sub: "máx" });
    expect(symbolParts("v₀")).toEqual({ base: "v₀" });
    expect(symbolParts("n")).toEqual({ base: "n" });
  });
});

describe("Notación científica con coma", () => {
  test("escribe mantisa con coma y potencia de 10 con exponente en superíndice", () => {
    expect(formatScientific(0.0502, 2)).toBe("5,02·10⁻²");
    expect(formatScientific(4.4e-5, 2)).toBe("4,40·10⁻⁵");
    expect(formatScientific(12345, 1)).toBe("1,2·10⁴");
  });

  test("cero y negativos", () => {
    expect(formatScientific(0, 2)).toBe("0");
    expect(formatScientific(-0.0031, 1)).toBe("−3,1·10⁻³");
  });
});

describe("Símbolos con algo después del subíndice", () => {
  test("«C_d·A» pone solo «d» abajo y deja «·A» normal", () => {
    expect(symbolParts("C_d·A")).toEqual({ base: "C", sub: "d", rest: "·A" });
    expect(symbolParts("x_máx")).toEqual({ base: "x", sub: "máx" });
    expect(symbolParts("H")).toEqual({ base: "H" });
  });
});

describe("Signo menos tipográfico en todos los números (revisión final del bloque 8)", () => {
  test("formatNumber usa «−», y lo que redondea a cero no lleva signo", () => {
    expect(formatNumber(-1.234, 2)).toBe("−1,23");
    expect(formatNumber(-0.001, 2)).toBe("0,00");
    expect(formatNumber(-0, 1)).toBe("0,0");
    expect(parseDecimal(formatNumber(-2.5, 1))).toBe(-2.5);
  });

  test("el lienzo y los ejes de las gráficas también", () => {
    expect(fmt(-1.5, 1)).toBe("−1,5");
    expect(fmt(-0.004, 2)).toBe("0,00");
    expect(chartNumber(-20)).toBe("−20");
  });
});
