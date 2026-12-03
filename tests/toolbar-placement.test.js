import { describe, test, expect } from "vitest";
import { menuPlacement, EDGE_MARGIN_PX, MENU_GAP_PX } from "../src/lib/toolbar-placement.ts";

const canvas = { width: 1000, height: 600 };
const menu = { width: 200, height: 240 };
/** Caja del elemento en px: el punto (y su loop, si tiene). */
const box = (left, top, right, bottom) => ({ left, top, right, bottom });

describe("Dónde va el menú vertical del punto", () => {
  test("a la derecha del elemento, centrado en el punto", () => {
    const at = menuPlacement(box(400, 280, 420, 300), 290, menu, canvas);

    expect(at).toEqual({ x: 420 + MENU_GAP_PX, y: 290 - 120, side: "right" });
  });

  test("a la izquierda si a la derecha no entra", () => {
    const at = menuPlacement(box(850, 280, 870, 300), 290, menu, canvas);

    expect(at.side).toBe("left");
    expect(at.x).toBe(850 - MENU_GAP_PX - 200);
  });

  test("nunca tapa la caja del elemento (el loop incluido)", () => {
    // Un loop ancho: la caja va de 300 a 520 px.
    const at = menuPlacement(box(300, 120, 520, 300), 300, menu, canvas);

    expect(at.x >= 520 || at.x + menu.width <= 300).toBe(true);
  });

  test("sin salir del lienzo por arriba ni por abajo", () => {
    const high = menuPlacement(box(400, 10, 420, 30), 20, menu, canvas);
    const low = menuPlacement(box(400, 570, 420, 590), 580, menu, canvas);

    expect(high.y).toBe(EDGE_MARGIN_PX);
    expect(low.y).toBe(600 - EDGE_MARGIN_PX - 240);
  });

  test("en un lienzo angosto (teléfono), si no entra a ningún costado va debajo o arriba del elemento, sin taparlo", () => {
    const narrow = { width: 390, height: 600 };

    const below = menuPlacement(box(150, 100, 240, 200), 150, menu, narrow);
    const above = menuPlacement(box(150, 380, 240, 470), 425, menu, narrow);

    expect(below).toMatchObject({ side: "below", y: 200 + MENU_GAP_PX });
    expect(above).toMatchObject({ side: "above", y: 380 - MENU_GAP_PX - 240 });
    for (const at of [below, above]) {
      expect(at.x).toBeGreaterThanOrEqual(EDGE_MARGIN_PX);
      expect(at.x + menu.width).toBeLessThanOrEqual(390 - EDGE_MARGIN_PX);
    }
  });

  test("no tapa las manijas de otros elementos: si el costado las tapa, prueba el otro lado y después arriba", () => {
    // El vecino de la derecha (punto 3) queda donde iría el menú; el de la izquierda (A), también.
    const element = box(300, 380, 360, 480);
    const right = box(380, 400, 410, 430);
    const left = box(140, 380, 170, 410);

    const at = menuPlacement(element, 470, menu, canvas, [right, left]);

    expect(at.side).toBe("above");
    expect(at.y + menu.height).toBeLessThanOrEqual(380 - MENU_GAP_PX);
  });

  test("si todo lugar tapa alguna manija, elige el que tapa menos", () => {
    const element = box(400, 280, 420, 300);
    const obstacles = [box(440, 200, 460, 220), box(500, 300, 520, 320), box(300, 290, 320, 310)];

    const at = menuPlacement(element, 290, menu, { width: 1000, height: 600 }, obstacles);
    const covers = obstacle => obstacle.left < at.x + menu.width && at.x < obstacle.right && obstacle.top < at.y + menu.height && at.y < obstacle.bottom;

    expect(obstacles.filter(covers).length).toBeLessThanOrEqual(1);
  });

  test("en un lienzo bajo, si centrado al costado tapa una manija y arriba o abajo no entra, se corre en vertical sobre ese costado", () => {
    // Medido a 1440 × 900 con el panel de gráficas y un panel lateral abiertos: el lienzo mide 443 px de alto.
    const low = { width: 1092, height: 443 };
    const small = { width: 200, height: 211 };
    const element = box(296, 205, 348, 282);
    const start = box(143, 165, 203, 225);
    const neighbour = box(440, 225, 472, 257);

    const at = menuPlacement(element, 266, small, low, [start, neighbour]);
    const covers = obstacle => obstacle.left < at.x + small.width && at.x < obstacle.right && obstacle.top < at.y + small.height && at.y < obstacle.bottom;

    expect(at).toMatchObject({ side: "right", x: 348 + MENU_GAP_PX });
    expect([start, neighbour].filter(covers)).toEqual([]);
    // Lo mínimo: el borde de abajo, justo sobre la manija del vecino.
    expect(at.y).toBe(225 - 211);
  });
});

