import { describe, test, expect } from "vitest";
import { firstFreeBox, leftOfBlockers } from "../src/ui/charts/annotations.js";

describe("Etiquetas de las gráficas que no se pisan (pendiente 255)", () => {
  const letterB = { left: 230, top: 4, width: 12, height: 14 };
  const eventLabel = { left: 218, top: 18, width: 40, height: 14 };

  test("la etiqueta de una línea de referencia va a la derecha si ahí no hay otra", () => {
    // Arrange
    const right = { left: 200, top: 60, width: 36, height: 14 };
    const left = { left: 40, top: 60, width: 36, height: 14 };

    // Act + Assert
    expect(firstFreeBox([right, left], [letterB, eventLabel])).toBe(right);
  });

  test("si a la derecha está la letra de un punto o un incumplimiento, va a la izquierda", () => {
    const right = { left: 214, top: 8, width: 36, height: 14 };
    const left = { left: 40, top: 8, width: 36, height: 14 };

    expect(firstFreeBox([right, left], [letterB, eventLabel])).toBe(left);
  });

  test("si no entra en ningún lado, no se escribe (la línea queda)", () => {
    const right = { left: 214, top: 8, width: 36, height: 14 };

    expect(firstFreeBox([right], [letterB])).toBeNull();
  });

  test("cajas que solo se tocan en el borde no se pisan", () => {
    const below = { left: 230, top: 18, width: 12, height: 14 };

    expect(firstFreeBox([below], [letterB])).toBe(below);
  });

  test("si la derecha está tapada por la letra y el incumplimiento, la etiqueta se corre justo a su izquierda", () => {
    // Arrange: «+5,0 g» arriba a la derecha, sobre B y «6,62 g»
    const right = { left: 214, top: 8, width: 36, height: 14 };

    // Act
    const beside = leftOfBlockers(right, [letterB, eventLabel], 4);

    // Assert: termina 4 px antes del borde izquierdo de lo que la tapa (218)
    expect(beside).toEqual({ left: 178, top: 8, width: 36, height: 14 });
    expect(firstFreeBox([beside], [letterB, eventLabel])).toBe(beside);
  });

  test("sin nada que la tape no hay que correrla", () => {
    expect(leftOfBlockers({ left: 200, top: 60, width: 36, height: 14 }, [letterB, eventLabel], 4)).toBeNull();
  });
});
