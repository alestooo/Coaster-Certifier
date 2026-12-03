import { describe, test, expect } from "vitest";
import { DRAG_THRESHOLD_PX, TOUCH_DRAG_THRESHOLD_PX, isDrag } from "../src/lib/drag-intent.ts";

describe("Clic contra arrastre (retoques: soltar un arrastre no abre el menú)", () => {
  test("el umbral es de 4 px, el mismo que separa un clic de un paneo en el lienzo", () => {
    expect(DRAG_THRESHOLD_PX).toBe(4);
  });

  test("un temblor de 3 px sigue siendo un clic; 4 px ya es un arrastre, en cualquier dirección", () => {
    const start = { x: 100, y: 100 };

    expect(isDrag(start, { x: 103, y: 100 })).toBe(false);
    expect(isDrag(start, { x: 102, y: 102 })).toBe(false);
    expect(isDrag(start, { x: 104, y: 100 })).toBe(true);
    expect(isDrag(start, { x: 100, y: 96 })).toBe(true);
  });

  test("con el dedo el margen es mayor (revisión final): un roce de 9 px sigue siendo un toque; 10 px ya es un arrastre", () => {
    const start = { x: 100, y: 100, pointerType: "touch" };

    expect(TOUCH_DRAG_THRESHOLD_PX).toBe(10);
    expect(isDrag(start, { x: 105, y: 100 })).toBe(false);
    expect(isDrag(start, { x: 106, y: 106 })).toBe(false);
    expect(isDrag(start, { x: 110, y: 100 })).toBe(true);
  });

  test("con el lápiz o sin tipo de puntero vale el margen del mouse", () => {
    expect(isDrag({ x: 0, y: 0, pointerType: "pen" }, { x: 4, y: 0 })).toBe(true);
    expect(isDrag({ x: 0, y: 0, pointerType: "mouse" }, { x: 3, y: 0 })).toBe(false);
  });
});
