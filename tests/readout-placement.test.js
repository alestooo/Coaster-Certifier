import { describe, test, expect } from "vitest";
import { readoutPlacement } from "../src/lib/readout-placement.ts";

const CANVAS = { width: 800, height: 500 };
const CARD = { width: 220, height: 52 };
const CLEARANCE = 16;

describe("Colocación de la lectura junto a una manija", () => {
  test("arriba a la derecha si entra", () => {
    expect(readoutPlacement({ x: 300, y: 300 }, CARD, CANVAS, [], CLEARANCE)).toEqual({ left: 316, top: 232 });
  });

  test("junto al borde derecho va a la izquierda", () => {
    expect(readoutPlacement({ x: 700, y: 300 }, CARD, CANVAS, [], CLEARANCE)).toEqual({ left: 464, top: 232 });
  });

  test("junto al borde de arriba va abajo", () => {
    expect(readoutPlacement({ x: 300, y: 30 }, CARD, CANVAS, [], CLEARANCE)).toEqual({ left: 316, top: 46 });
  });

  test("en la esquina de arriba a la derecha va abajo a la izquierda", () => {
    expect(readoutPlacement({ x: 700, y: 30 }, CARD, CANVAS, [], CLEARANCE)).toEqual({ left: 464, top: 46 });
  });

  test("esquiva el menú", () => {
    const menu = { left: 310, right: 600, top: 150, bottom: 290 };

    expect(readoutPlacement({ x: 300, y: 300 }, CARD, CANVAS, [menu], CLEARANCE)).toEqual({ left: 64, top: 232 });
  });

  test("nunca tapa la manija y queda dentro del lienzo", () => {
    // Arrange: un lienzo de teléfono donde a menudo no entra ninguna esquina.
    const canvas = { width: 390, height: 400 };
    const crosses = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;

    for (let x = 0; x <= canvas.width; x += 10) {
      for (let y = 0; y <= canvas.height; y += 10) {
        // Act
        const { left, top } = readoutPlacement({ x, y }, CARD, canvas, [], CLEARANCE);
        const card = { left, top, right: left + CARD.width, bottom: top + CARD.height };
        const handle = { left: x - CLEARANCE, right: x + CLEARANCE, top: y - CLEARANCE, bottom: y + CLEARANCE };

        // Assert
        expect(crosses(card, handle), `(${x}, ${y})`).toBe(false);
        expect(card.left >= 0 && card.top >= 0 && card.right <= canvas.width && card.bottom <= canvas.height, `(${x}, ${y})`).toBe(true);
      }
    }
  });
});
