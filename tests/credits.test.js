import { describe, test, expect } from "vitest";
import { CREDITS, initials } from "../src/lib/credits.ts";

describe("Créditos", () => {
  test("las iniciales son del primer nombre y del primer apellido", () => {
    expect(initials("Alejandro Soto Víquez")).toBe("AS");
    expect(initials("Dylan Josué Chaves Hernández")).toBe("DC");
    expect(initials("Minor Andrés Mora Vargas")).toBe("MM");
  });

  test("los integrantes son los tres del Grupo A, y el curso es una lista de cuatro datos", () => {
    expect(CREDITS.team).toEqual(["Alejandro Soto Víquez", "Dylan Josué Chaves Hernández", "Minor Andrés Mora Vargas"]);
    expect(CREDITS.course.map(item => item.label)).toEqual(["Universidad", "Curso", "Período", "Docente"]);
    expect(CREDITS.course.find(item => item.label === "Docente")?.value).toBe("Andrés Castro Núñez");
  });
});
