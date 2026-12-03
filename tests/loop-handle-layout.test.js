import { describe, test, expect } from "vitest";
import { loopHandleLayout, MIN_TOP_GAP_PX, MIN_RADIUS_OFFSET_PX } from "../src/lib/loop-handle-layout.ts";

const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

describe("Manijas de un loop en pantalla", () => {
  test("un loop grande se dibuja a escala: cima y radio donde están", () => {
    const layout = loopHandleLayout({ x: 300, y: 400 }, { x: 302, y: 250 }, 40);

    expect(layout.top).toEqual({ x: 302, y: 250 });
    expect(layout.radius).toEqual({ x: 342, y: 290 });
  });

  test("un loop chico separa la cima de la base y el radio de la cima, sin que se tapen", () => {
    // Arrange: 12 m con R = 2,75 m a ≈ 1,5 px/m (teléfono).
    const base = { x: 120, y: 430 };

    // Act
    const layout = loopHandleLayout(base, { x: 121, y: 412 }, 4);

    // Assert
    expect(base.y - layout.top.y).toBeGreaterThanOrEqual(MIN_TOP_GAP_PX);
    expect(layout.radius.x - layout.top.x).toBeGreaterThanOrEqual(MIN_RADIUS_OFFSET_PX);
    expect(distance(layout.radius, layout.top)).toBeGreaterThan(18);
    expect(distance(layout.radius, base)).toBeGreaterThan(18);
  });

  test("mientras se arrastra la cima, su manija no salta al apretar y sigue al dedo en los dos sentidos (pendiente 90)", () => {
    // Arrange: un loop chico, con la cima a 10 px de la base; la manija se ve 36 px arriba de la base
    const base = { x: 120, y: 430 };
    const top = { x: 121, y: 420 };
    const resting = loopHandleLayout(base, top, 4);
    const gapAtPress = resting.top.y - top.y;

    // Act: al apretar, y con el dedo 10 px más arriba y 10 px más abajo
    const pressed = loopHandleLayout(base, top, 4, gapAtPress);
    const up = loopHandleLayout(base, { ...top, y: top.y - 10 }, 4, gapAtPress);
    const down = loopHandleLayout(base, { ...top, y: top.y + 10 }, 4, gapAtPress);

    // Assert
    expect(resting.top.y).toBe(base.y - MIN_TOP_GAP_PX);
    expect(pressed.top).toEqual(resting.top);
    expect(up.top.y).toBe(resting.top.y - 10);
    expect(down.top.y).toBe(resting.top.y + 10);
    expect(down.radius.x - down.top.x).toBeGreaterThanOrEqual(MIN_RADIUS_OFFSET_PX);
  });
});
