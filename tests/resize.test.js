import { describe, test, expect } from "vitest";
import { resizeByKey, clampSize, RESIZE_STEP_PX, RESIZE_SHIFT_FACTOR, dragSize } from "../src/lib/ui/resize.ts";

const limits = { min: 200, max: 585 };

describe("Cambiar un alto con el teclado", () => {
  test("las flechas cambian 16 px, 64 con Shift, dentro de los límites", () => {
    expect(resizeByKey("ArrowUp", false, 360, limits)).toBe(376);
    expect(resizeByKey("ArrowDown", true, 360, limits)).toBe(296);
    expect(resizeByKey("ArrowUp", true, 560, limits)).toBe(585);
    expect(resizeByKey("ArrowDown", false, 205, limits)).toBe(200);
    expect(resizeByKey("a", false, 360, limits)).toBeNull();
  });

  test("el paso es de 16 px y Shift lo multiplica por 4", () => {
    expect(RESIZE_STEP_PX).toBe(16);
    expect(RESIZE_SHIFT_FACTOR).toBe(4);
  });

  test("recortar a los límites", () => {
    expect([100, 300, 900].map(value => clampSize(value, limits))).toEqual([200, 300, 585]);
  });
});

describe("Arrastre del borde (revisión final: el alto no queda viejo)", () => {
  const limits = { min: 100, max: 600 };

  test("antes de moverse, quedar en el punto de partida no cambia nada", () => {
    expect(dragSize({ startY: 400, startValue: 300, moved: false }, 400, limits)).toBeNull();
  });

  test("después de moverse, volver al punto de partida devuelve el alto del principio", () => {
    expect(dragSize({ startY: 400, startValue: 300, moved: true }, 400, limits)).toBe(300);
  });

  test("subir el puntero agranda el panel, dentro de los límites", () => {
    expect(dragSize({ startY: 400, startValue: 300, moved: false }, 350, limits)).toBe(350);
    expect(dragSize({ startY: 400, startValue: 300, moved: true }, -1000, limits)).toBe(600);
  });
});
