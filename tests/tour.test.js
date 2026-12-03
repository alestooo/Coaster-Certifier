import { describe, test, expect } from "vitest";
import { TOUR_STEPS, TOUR_STORAGE_KEY, tourSeen, markTourSeen, cardPlacement, CARD_GAP_PX, VIEWPORT_MARGIN_PX } from "../src/lib/tour.ts";

/** Almacenamiento en memoria con la forma de localStorage. */
function memory() {
  const data = new Map();
  return { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, String(value)) };
}

const viewport = { width: 1440, height: 900 };
const card = { width: 340, height: 180 };

describe("Recorrido guiado", () => {
  test("los textos no mandan a controles que ya no existen", () => {
    for (const step of TOUR_STEPS) expect(step.text, step.id).not.toMatch(/libro de la barra|«Puntos»/);
  });

  test("tiene los siete pasos acordados, cada uno con su destino, título y texto", () => {
    expect(TOUR_STEPS.map(step => step.target)).toEqual(["track", "track", "playback", "verdict", "verdict", "estimate", "passengers"]);
    expect(new Set(TOUR_STEPS.map(step => step.id)).size).toBe(7);
    for (const step of TOUR_STEPS) {
      expect(step.title.length).toBeGreaterThan(3);
      expect(step.text.length).toBeGreaterThan(20);
    }
    expect(TOUR_STEPS.at(-1).text).toMatch(/Ayuda|\(\?\)/);
  });

  test("se recuerda que ya se vio; sin almacenamiento disponible no falla", () => {
    const storage = memory();

    expect(tourSeen(storage)).toBe(false);
    markTourSeen(storage);
    expect(tourSeen(storage)).toBe(true);
    expect(storage.getItem(TOUR_STORAGE_KEY)).toBe("1");

    const broken = { getItem: () => { throw new Error("bloqueado"); }, setItem: () => { throw new Error("bloqueado"); } };
    expect(tourSeen(broken)).toBe(false);
    expect(() => markTourSeen(broken)).not.toThrow();
    expect(tourSeen(null)).toBe(false);
  });

  test("la tarjeta va debajo de lo resaltado, o arriba si no entra, sin salir de la pantalla", () => {
    const button = { left: 1300, top: 10, right: 1430, bottom: 44 };
    // La barra de reproducción, abajo: debajo no entra la tarjeta.
    const bottomBar = { left: 12, top: 700, right: 470, bottom: 760 };

    const below = cardPlacement(button, card, viewport);
    const above = cardPlacement(bottomBar, card, viewport);

    expect(below).toEqual({ x: viewport.width - VIEWPORT_MARGIN_PX - card.width, y: 44 + CARD_GAP_PX });
    expect(above).toEqual({ x: (12 + 470) / 2 - card.width / 2, y: 700 - CARD_GAP_PX - card.height });
  });

  test("si lo resaltado ocupa casi toda la pantalla (la pista), la tarjeta queda adentro, abajo y centrada", () => {
    const stage = { left: 0, top: 50, right: 1440, bottom: 700 };

    const at = cardPlacement(stage, card, viewport);

    expect(at.x).toBe((1440 - card.width) / 2);
    expect(at.y + card.height).toBeLessThanOrEqual(700 - CARD_GAP_PX);
  });

  test("sin destino (no está en pantalla), la tarjeta va al centro", () => {
    expect(cardPlacement(null, card, viewport)).toEqual({ x: (1440 - 340) / 2, y: (900 - 180) / 2 });
  });
});
