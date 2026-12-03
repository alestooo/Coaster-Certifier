import { describe, test, expect } from "vitest";
import { ResultCache } from "../src/lib/result-cache.ts";

describe("ResultCache: los últimos resultados calculados", () => {
  test("guarda hasta su capacidad y olvida la menos usada", () => {
    const cache = new ResultCache(2);

    cache.set("a", 1);
    cache.set("b", 2);
    cache.set("c", 3);

    expect(cache.size).toBe(2);
    expect(cache.has("a")).toBe(false);
    expect(cache.get("b")).toBe(2);
    expect(cache.get("c")).toBe(3);
  });

  test("leer renueva: la leída no es la próxima en irse", () => {
    const cache = new ResultCache(2);
    cache.set("a", 1);
    cache.set("b", 2);

    expect(cache.get("a")).toBe(1);
    cache.set("c", 3);

    expect(cache.has("a")).toBe(true);
    expect(cache.has("b")).toBe(false);
  });

  test("escribir sobre una clave la renueva y cambia su valor", () => {
    const cache = new ResultCache(2);
    cache.set("a", 1);
    cache.set("b", 2);

    cache.set("a", 10);
    cache.set("c", 3);

    expect(cache.size).toBe(2);
    expect(cache.get("a")).toBe(10);
    expect(cache.has("b")).toBe(false);
  });

  test("has no renueva y una clave ausente da undefined", () => {
    const cache = new ResultCache(2);
    cache.set("a", 1);
    cache.set("b", 2);

    expect(cache.has("a")).toBe(true);
    cache.set("c", 3);

    expect(cache.has("a")).toBe(false);
    expect(cache.get("a")).toBeUndefined();
  });

  test("clear la vacía", () => {
    const cache = new ResultCache(3);
    cache.set("a", 1);
    cache.set("b", 2);

    cache.clear();

    expect(cache.size).toBe(0);
    expect(cache.has("a")).toBe(false);
  });

  test("una capacidad menor que 1 es un error", () => {
    expect(() => new ResultCache(0)).toThrow(RangeError);
    expect(() => new ResultCache(Number.NaN)).toThrow(RangeError);
    expect(() => new ResultCache(1.5)).toThrow(RangeError);
  });
});
