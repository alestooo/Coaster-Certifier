import { describe, test, expect } from "vitest";
import { TOUR_STEPS, TOUR_STORAGE_KEY, tourSeen, markTourSeen, cardPlacement, placeCard, unionRect, firstEditableIndex, sceneState, CARD_GAP_PX, VIEWPORT_MARGIN_PX } from "../src/lib/tour.ts";

/** Almacenamiento en memoria con la forma de localStorage. */
function memory() {
  const data = new Map();
  return { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, String(value)) };
}

const viewport = { width: 1440, height: 900 };
const card = { width: 340, height: 180 };

describe("Recorrido guiado", () => {
  test("los textos no mandan a controles que ya no existen", () => {
    for (const step of TOUR_STEPS) expect(step.text, step.id).not.toMatch(/libro de la barra|«Puntos»|Saltar|telemetría/);
  });

  test("tiene los diez pasos del spec con sus destinos y escenas", () => {
    expect(TOUR_STEPS.map(step => [step.id, step.targets, step.scene])).toEqual([
      ["pista", ["track"], {}],
      ["editar", ["element-menu", "side-panel"], { selectPoint: true }],
      ["reproducir", ["playback"], {}],
      ["vista", ["view-button", "view"], { view: true }],
      ["graficas", ["charts"], { charts: true }],
      ["dictamen", ["verdict", "side-panel"], { panel: "verdict" }],
      ["optimizar", ["side-panel"], { panel: "optimize" }],
      ["estimacion", ["estimate", "side-panel"], { panel: "estimate" }],
      ["pasajeros", ["passengers", "side-panel"], { panel: "passengers" }],
      ["ayuda", ["help"], {}]
    ]);
    for (const step of TOUR_STEPS) {
      expect(step.title.length, step.id).toBeGreaterThan(3);
      expect(step.text.length, step.id).toBeGreaterThan(20);
    }
    expect(TOUR_STEPS.at(-1).text).toBe("La guía, este recorrido, los atajos y los créditos están acá.");
  });

  test("la unión de varios destinos es la caja que los contiene; sin destinos, nada", () => {
    const a = { left: 10, top: 20, right: 30, bottom: 40 };
    const b = { left: 5, top: 50, right: 25, bottom: 60 };

    expect(unionRect([a, b])).toEqual({ left: 5, top: 20, right: 30, bottom: 60 });
    expect(unionRect([a])).toEqual(a);
    expect(unionRect([])).toBeNull();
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

  test("con el Dictamen y su panel lateral resaltados, la tarjeta va a la izquierda del panel sin tapar ninguno", () => {
    const verdictButton = { left: 1250, top: 10, right: 1420, bottom: 50 };
    const panel = { left: 1060, top: 64, right: 1440, bottom: 900 };

    const at = placeCard([verdictButton, panel], card, viewport);

    expect(at).toEqual({ x: panel.left - CARD_GAP_PX - card.width, y: VIEWPORT_MARGIN_PX });
  });

  test("en el teléfono, con un botón de la barra y la hoja resaltados, la tarjeta va arriba de la hoja", () => {
    const phone = { width: 390, height: 844 };
    const phoneCard = { width: 366, height: 180 };
    const verdictButton = { left: 300, top: 8, right: 382, bottom: 40 };
    const sheet = { left: 0, top: 420, right: 390, bottom: 844 };

    const at = placeCard([verdictButton, sheet], phoneCard, phone);

    expect(at.y + phoneCard.height).toBeLessThanOrEqual(sheet.top);
    expect(at.y).toBeGreaterThanOrEqual(verdictButton.bottom);
    expect(at.x).toBeGreaterThanOrEqual(VIEWPORT_MARGIN_PX);
  });

  test("con solo el panel lateral resaltado (Optimizar), la tarjeta va a su izquierda", () => {
    const panel = { left: 1060, top: 64, right: 1440, bottom: 900 };

    expect(placeCard([panel], card, viewport)).toEqual({ x: panel.left - CARD_GAP_PX - card.width, y: panel.top });
  });

  test("con un solo destino o ninguno, coloca como cardPlacement", () => {
    const track = { left: 0, top: 60, right: 1440, bottom: 880 };

    expect(placeCard([track], card, viewport)).toEqual(cardPlacement(track, card, viewport));
    expect(placeCard([], card, viewport)).toEqual(cardPlacement(null, card, viewport));
  });

  test("el paso «Editar» elige el primer punto; sin puntos, la primera colina o el final", () => {
    const start = { type: "start" };
    const point = { type: "point", x: 40, y: 0 };
    const hill = { type: "hill", x: 60, height: 10, crestRadius: 20 };
    const end = { type: "end", x: 120 };

    expect(firstEditableIndex([start, hill, point, end])).toBe(2);
    expect(firstEditableIndex([start, hill, end])).toBe(1);
    expect(firstEditableIndex([start, end])).toBe(1);
    expect(firstEditableIndex([start])).toBeNull();
  });

  test("cada escena fija todo lo que controla; lo que no nombra queda como estaba antes del recorrido", () => {
    const track = [{ type: "start" }, { type: "point", x: 40, y: 0 }, { type: "end", x: 120 }];
    const clean = { panel: null, selectedArea: null, selectedElement: null, viewHeld: false };

    expect(sceneState({}, { chartsOpen: false }, track)).toEqual({ ...clean, chartsOpen: false });
    expect(sceneState({ charts: true }, { chartsOpen: false }, track)).toEqual({ ...clean, chartsOpen: true });
    expect(sceneState({ view: true }, { chartsOpen: true }, track)).toEqual({ ...clean, viewHeld: true, chartsOpen: true });
    expect(sceneState({ panel: "verdict" }, { chartsOpen: false }, track)).toEqual({ ...clean, panel: "verdict", chartsOpen: false });
    expect(sceneState({ selectPoint: true }, { chartsOpen: false }, track)).toEqual({ ...clean, panel: "selection", selectedElement: 1, chartsOpen: false });
    expect(sceneState({ selectPoint: true }, { chartsOpen: false }, [{ type: "start" }])).toEqual({ ...clean, chartsOpen: false });
  });
});
