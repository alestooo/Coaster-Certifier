import { describe, test, expect } from "vitest";
import { placePopover } from "../src/lib/ui/popover-place";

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
