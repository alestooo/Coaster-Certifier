import { describe, test, expect } from "vitest";
import { placeBelow, fitLeft, placePopover, LIST_MAX_HEIGHT_PX } from "../src/lib/ui/popover-place";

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

describe("Colocación de un panel anclado (placePopover)", () => {
  const VIEWPORT = { width: 1440, height: 900 };

  test("abre abajo y alineado al disparador si entra", () => {
    const place = placePopover({ top: 100, bottom: 136, left: 50, right: 150 }, { width: 200, height: 150 }, VIEWPORT);

    expect(place).toEqual({ top: 140, left: 50, side: "below", maxHeight: 752 });
  });

  test("en la esquina de abajo abre hacia arriba, alineado a la derecha", () => {
    const place = placePopover({ top: 800, bottom: 842, left: 1380, right: 1422 }, { width: 220, height: 180 }, VIEWPORT, { side: "above", align: "end" });

    expect(place).toMatchObject({ top: 616, left: 1202, side: "above" });
  });

  test("si abajo no entra, voltea hacia arriba", () => {
    const place = placePopover({ top: 700, bottom: 736, left: 50, right: 150 }, { width: 200, height: 300 }, VIEWPORT);

    expect(place).toMatchObject({ side: "above", top: 396 });
  });

  test("si no entra de ningún lado, va del que tenga más lugar y con alto máximo", () => {
    const place = placePopover({ top: 100, bottom: 136, left: 10, right: 50 }, { width: 200, height: 400 }, { width: 390, height: 300 });

    expect(place).toMatchObject({ side: "below", maxHeight: 152 });
  });

  test("nunca sale por los costados", () => {
    const panel = { width: 300, height: 100 };

    expect(placePopover({ top: 100, bottom: 136, left: 1300, right: 1340 }, panel, VIEWPORT).left).toBe(1040);
    expect(placePopover({ top: 100, bottom: 136, left: 4, right: 40 }, panel, VIEWPORT, { align: "end" }).left).toBe(8);
    expect(placePopover({ top: 100, bottom: 136, left: 50, right: 150 }, { width: 1500, height: 100 }, VIEWPORT).left).toBe(8);
  });
});
