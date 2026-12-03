import { describe, test, expect } from "vitest";
import { pinLift, trainScreenPoints } from "../src/lib/issue-pins.ts";
import { buildTrack, resolveConfig, findScenario, geometryAt } from "../src/physics/index.js";

describe("El pin de un incumplimiento no tapa al tren (pendiente 104)", () => {
  test("si el tren está detenido sobre el incumplimiento, el pin sube lo que mide el tren", () => {
    // Arrange: el tren se detuvo justo donde se rechazó
    const pin = { x: 400, y: 300 };
    const train = [{ x: 404, y: 301 }, { x: 380, y: 305 }];

    // Act + Assert
    expect(pinLift(pin, train, 32)).toBe(32);
  });

  test("con el tren en otro lado, el pin queda en su lugar", () => {
    expect(pinLift({ x: 400, y: 300 }, [{ x: 100, y: 300 }, { x: 60, y: 310 }], 32)).toBe(0);
    expect(pinLift({ x: 400, y: 300 }, [], 32)).toBe(0);
  });

  test("los puntos del tren van de la cabeza a la cola, sobre la vía", () => {
    // Arrange
    const config = resolveConfig({ ...findScenario("certification").config, trainCars: 3, carSpacing: 4 });
    const track = buildTrack(config);
    const identity = point => ({ x: point.x, y: point.y });

    // Act
    const points = trainScreenPoints(track, 100, config, identity);

    // Assert: la cabeza en s = 100 y la cola 8 m atrás
    const head = geometryAt(track, 100);
    const tail = geometryAt(track, 92);
    expect(points[0]).toEqual({ x: head.x, y: head.y });
    expect(points.at(-1)).toEqual({ x: tail.x, y: tail.y });
    expect(points.length).toBeGreaterThanOrEqual(3);
  });
});
