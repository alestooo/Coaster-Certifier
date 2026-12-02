import { describe, test, expect } from "vitest";
import { placeBelow, fitLeft, LIST_MAX_HEIGHT_PX } from "../src/lib/ui/popover-place";

const rect = (top, height = 32, left = 100, width = 160) => ({ top, bottom: top + height, left, width });

describe("Ubicación de las listas desplegables", () => {
  test("abre hacia abajo cuando hay lugar, alineada al disparador", () => {
    expect(placeBelow(rect(100), 900)).toEqual({ top: 136, left: 100, minWidth: 160, flip: false });
  });

  test("abre hacia arriba cerca del borde inferior si arriba entra", () => {
    const place = placeBelow(rect(800), 900);
    expect(place.flip).toBe(true);
    expect(place.top).toBe(796);
  });

  test("sin lugar arriba tampoco, abre hacia abajo", () => {
    expect(placeBelow(rect(LIST_MAX_HEIGHT_PX - 10, 32), LIST_MAX_HEIGHT_PX + 40).flip).toBe(false);
  });

  test("si la lista no entra a la derecha, se alinea al borde derecho del disparador", () => {
    // Disparador de 1200 a 1360 en una ventana de 1440; la lista mide 280.
    expect(fitLeft({ left: 1200, width: 160 }, 280, 1440)).toBe(1080);
  });

  test("si entra, queda alineada a la izquierda del disparador", () => {
    expect(fitLeft({ left: 100, width: 160 }, 280, 1440)).toBe(100);
  });

  test("nunca sale por la izquierda de la ventana", () => {
    expect(fitLeft({ left: 20, width: 60 }, 380, 390)).toBe(8);
  });
});
