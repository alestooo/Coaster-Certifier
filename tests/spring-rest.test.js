import { describe, test, expect } from "vitest";
import { runSimulation, evaluateRun, resolveConfig, findScenario } from "../src/physics/index.js";

/** Rapidez por debajo de la cual el movimiento ya no se ve (m/s): 1 cm/s es menos de 0,2 mm por cuadro. */
const VISIBLE_SPEED = 0.01;

const springDamped = damping => resolveConfig({ ...findScenario("spring-damped").config, springDamping: damping });

/** Último instante en que el tren se movía a la vista. */
function lastVisibleMotion(history) {
  let last = 0;
  for (const state of history) if (Math.abs(state.velocity) >= VISIBLE_SPEED) last = state.time;
  return last;
}

describe("Resorte con amortiguador: la corrida termina cuando el tren queda quieto (retoques)", () => {
  for (const damping of [8000, 20000, 40000]) {
    test(`con c = ${damping} N·s/m termina detenido a menos de 1 s de su último movimiento visible, y aprueba`, () => {
      const config = springDamped(damping);

      const { history, final } = runSimulation(config);

      expect(final.status).toBe("stopped");
      expect(final.time - lastVisibleMotion(history)).toBeLessThan(1);
      expect(evaluateRun(history, config).approved).toBe(true);
    });
  }

  test("sin amortiguador (c = 0) el tren sigue rebotando: el criterio no corta oscilaciones", () => {
    const config = springDamped(0);

    const { final } = runSimulation(config);

    expect(final.status).toBe("timeout");
  });

  test("el balance de energía se mantiene al dar por detenido el tren", () => {
    const config = springDamped(40000);

    const { history } = runSimulation(config);

    // `balanceError`: E_mecánica + E_disipada − E_inicial − W_entrada, relativo a la energía inicial.
    const last = history.at(-1).energies;
    expect(Math.abs(last.balanceError) / last.initial).toBeLessThan(1e-3);
  });
});
