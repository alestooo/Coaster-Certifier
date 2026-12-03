import { describe, test, expect } from "vitest";
import { COLUMN_CLEAR_PX, COLUMN_MIN_STAGE_PX, controlsInColumn } from "../src/lib/stage-layout.ts";
import { gaugePanel } from "../src/ui/renderer/hud.js";

describe("Controles del teléfono en columna bajo «Vista» (revisión de los retoques)", () => {
  test("la columna necesita 331 px de lienzo: «Vista», el zoom en vertical, el (?) y debajo la reproducción", () => {
    // 12 + 42 + 8 (Vista) + 151 (zoom) + 8 + 42 (?) + 8 + 48 (reproducción) + 12.
    expect(COLUMN_MIN_STAGE_PX).toBe(331);
  });

  test("en el teléfono, sin hoja y con lienzo alto, va en columna", () => {
    expect(controlsInColumn({ phone: true, stageHeight: 747, sheetCover: 0 })).toBe(true);
    expect(controlsInColumn({ phone: true, stageHeight: 331, sheetCover: 0 })).toBe(true);
  });

  test("con una hoja abierta, con el lienzo bajo (gráficas abiertas, teléfono acostado) o fuera del teléfono, va en fila", () => {
    expect(controlsInColumn({ phone: true, stageHeight: 747, sheetCover: 400 })).toBe(false);
    expect(controlsInColumn({ phone: true, stageHeight: 330, sheetCover: 0 })).toBe(false);
    expect(controlsInColumn({ phone: false, stageHeight: 747, sheetCover: 0 })).toBe(false);
  });
});

describe("Medidor de fuerza g debajo de «Vista» (revisión de los retoques)", () => {
  test("sin columna, el panel queda a 10 px del borde derecho, de 64 a 164 px", () => {
    expect(gaugePanel(390)).toEqual({ left: 252, top: 64, width: 128, height: 100 });
  });

  test("con la columna del teléfono, se corre a su izquierda con 8 px de aire", () => {
    const panel = gaugePanel(390, COLUMN_CLEAR_PX);
    const columnLeft = 390 - 12 - 42;

    expect(panel.left + panel.width + 8).toBe(columnLeft);
  });
});
