import { describe, test, expect } from "vitest";
import { fixTitle, changeReason, changeSymbol, changeValues, changeLabel, changeTooltip } from "../src/lib/fix-text.ts";

const loopHigher = { key: "loopHeight", label: "Altura del loop", unit: "m", before: 21.5, after: 24 };
const brakeShorter = { key: "brakingLength", label: "Zona de frenado", unit: "m", before: 80, after: 60 };

describe("Textos de las correcciones", () => {
  test("un solo cambio que aumenta se titula «Aumentar …» con la etiqueta de la interfaz", () => {
    expect(fixTitle({ changes: [loopHigher] })).toBe("Aumentar altura del loop");
    expect(fixTitle({ changes: [brakeShorter] })).toBe("Reducir largo de frenado");
  });

  test("varios cambios se titulan con lo que cambia, en palabras: «Cambiar altura del loop y largo de frenado»", () => {
    expect(fixTitle({ changes: [loopHigher, brakeShorter] })).toBe("Cambiar altura del loop y largo de frenado");
    expect(fixTitle({ changes: [loopHigher, brakeShorter, { key: "friction", label: "μ", unit: "", before: 0.01, after: 0 }] })).toBe(
      "Cambiar altura del loop, largo de frenado y fricción (rodadura y aire)"
    );
  });

  test("cada cambio se separa en símbolo y valores para dibujar el símbolo con subíndice", () => {
    expect(changeSymbol(loopHigher)).toBe("h_L");
    expect(changeValues(loopHigher)).toBe("21,5 → 24,0 m");
  });

  test("los valores usan los decimales del paso del campo", () => {
    expect(changeValues({ key: "initialHeight", label: "Altura inicial", unit: "m", before: 21.5, after: 16.13 })).toBe("21,5 → 16,1 m");
    expect(changeValues({ key: "brakingLength", label: "Largo de frenado", unit: "m", before: 30, after: 34.6 })).toBe("30 → 35 m");
    expect(changeValues({ key: "loopTopRadius", element: 2, label: "Radio en la cima del loop", unit: "m", before: 4, after: 3.333 })).toBe("4,00 → 3,33 m");
  });

  test("los cambios de elementos sin campo usan el paso y el símbolo de su panel", () => {
    const power = { key: "boosterPower", element: 3, label: "Potencia del lanzador", unit: "kW", before: 600, after: 750 };
    const damping = { key: "trimDamping", element: 4, label: "Coeficiente de los frenos de ajuste", unit: "N·s/m", before: 400, after: 520 };
    // El ancho del trazado es la x del final (E está 8 m antes de la recta final: no es x_E).
    const end = { key: "trackWidth", label: "Ancho del trazado", unit: "m", before: 120, after: 131.27 };

    expect(changeValues(power)).toBe("600 → 750 kW");
    expect(changeSymbol(power)).toBe("P");
    expect(changeSymbol(damping)).toBe("c");
    expect(changeSymbol(end)).toBe("W");
    expect(changeValues(end)).toBe("120,0 → 131,3 m");
  });

  test("sin paso conocido, dos decimales", () => {
    expect(changeValues({ key: "otra", label: "Otra", unit: "", before: 1, after: 1.2345 })).toBe("1,00 → 1,23");
  });

  test("el tooltip dice el nombre completo y el porqué", () => {
    const tip = changeTooltip({ key: "initialHeight", label: "Altura inicial", unit: "m", before: 21.5, after: 16 });

    expect(tip.startsWith("Altura de la cima inicial.")).toBe(true);
    expect(tip).toMatch(/energía/);
  });

  test("changeReason explica la física del cambio", () => {
    expect(changeReason(loopHigher)).toMatch(/abre la base/);
  });

  test("un cambio de elemento se titula con su nombre: «Aumentar radio en la cima del loop 2»", () => {
    const change = { key: "loopTopRadius", element: 3, label: "Radio en la cima del loop 2", unit: "m", before: 5, after: 6.5 };

    expect(fixTitle({ changes: [change] })).toBe("Aumentar radio en la cima del loop 2");
    expect(changeLabel(change)).toBe("Radio en la cima del loop 2");
    expect(changeSymbol(change)).toBe("R");
  });
});
