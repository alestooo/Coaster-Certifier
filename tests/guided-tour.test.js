import { describe, test, expect } from "vitest";
import { GuidedTour } from "../src/lib/guided-tour.svelte.ts";
import { TOUR_STEPS } from "../src/lib/tour.ts";

const TRACK = [{ type: "start" }, { type: "point", x: 40, y: 0 }, { type: "end", x: 120 }];
const ZOOMED = { view: { mode: "free", zoom: 2, centerX: 10, centerY: 5 }, zoomedForSelection: false };

/** Un taller de mentira que anota lo que el recorrido le pide. */
function fakeHost(state) {
  const calls = [];
  const host = {
    calls,
    state: { panel: null, selectedArea: null, selectedElement: null, chartsOpen: true, openIssue: false, time: 11, ...state },
    current() {
      const { panel, selectedArea, selectedElement, chartsOpen, time } = host.state;
      return { panel, selectedArea, selectedElement, chartsOpen, time };
    },
    hasIssue: () => host.state.openIssue,
    closeIssue() {
      calls.push("closeIssue");
      host.state = { ...host.state, openIssue: false, panel: null };
    },
    arrange(scene) {
      calls.push(["arrange", scene]);
      host.state = { ...host.state, ...scene };
    },
    track: () => TRACK,
    pause: () => calls.push("pause"),
    toStart: () => calls.push("toStart"),
    seek: time => calls.push(["seek", time]),
    viewSnapshot: () => ZOOMED,
    fitView: () => calls.push("fitView"),
    restoreView: view => calls.push(["restoreView", view])
  };
  return host;
}

describe("Recorrido guiado: escena limpia, escenas por paso y vuelta a como estaba", () => {
  test("al empezar cierra el problema abierto y deja la escena limpia, en pausa en A y encuadrada", () => {
    const host = fakeHost({ panel: "issue", openIssue: true });
    const tour = new GuidedTour(host);

    tour.start();

    expect(tour.touring).toBe(true);
    expect(host.calls).toEqual([
      "closeIssue",
      ["arrange", { panel: null, selectedArea: null, selectedElement: null, chartsOpen: true, viewHeld: false }],
      "pause",
      "toStart",
      "fitView"
    ]);
  });

  test("cada paso arma su escena con lo que había antes del recorrido", async () => {
    const host = fakeHost({ chartsOpen: false });
    const tour = new GuidedTour(host);
    tour.start();
    host.calls.length = 0;

    await tour.show(TOUR_STEPS.find(step => step.id === "editar"));
    await tour.show(TOUR_STEPS.find(step => step.id === "graficas"));

    expect(host.calls).toEqual([
      ["arrange", { panel: "selection", selectedArea: null, selectedElement: 1, chartsOpen: false, viewHeld: false }],
      ["arrange", { panel: null, selectedArea: null, selectedElement: null, chartsOpen: true, viewHeld: false }]
    ]);
  });

  test("al cerrar, el taller vuelve a como estaba (menos el problema), con su instante y su cámara", async () => {
    const host = fakeHost({ panel: "rules", chartsOpen: false, time: 11 });
    const tour = new GuidedTour(host);
    tour.start();
    await tour.show(TOUR_STEPS.find(step => step.id === "dictamen"));
    host.calls.length = 0;

    tour.close();

    expect(tour.touring).toBe(false);
    expect(host.calls).toEqual([
      ["arrange", { panel: "rules", selectedArea: null, selectedElement: null, chartsOpen: false, viewHeld: false }],
      ["seek", 11],
      ["restoreView", ZOOMED]
    ]);
  });

  test("empezar dos veces no pisa la foto del taller", () => {
    const host = fakeHost({ panel: "rules" });
    const tour = new GuidedTour(host);
    tour.start();
    tour.start();
    host.calls.length = 0;

    tour.close();

    expect(host.calls[0]).toEqual(["arrange", { panel: "rules", selectedArea: null, selectedElement: null, chartsOpen: true, viewHeld: false }]);
  });
});
