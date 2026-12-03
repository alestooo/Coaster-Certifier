import { describe, test, expect } from "vitest";
import { LazyDialog } from "../src/lib/lazy-dialog.ts";

/** Un módulo diferido de prueba: descarga bien o falla. */
const loaded = () => ({ load: () => Promise.resolve({}) });
const failing = () => ({ load: () => Promise.reject(new Error("sin red")) });

function fakeDialog() {
  return { opened: 0, open() { this.opened += 1; } };
}

describe("Diálogo que viaja aparte", () => {
  test("pedido antes de montarse, se abre apenas se monta", async () => {
    // Arrange
    const lazy = new LazyDialog(loaded());
    const dialog = fakeDialog();

    // Act
    const opening = lazy.open();
    await Promise.resolve();
    lazy.instance = dialog;

    // Assert
    expect(await opening).toBe(true);
    expect(dialog.opened).toBe(1);
  });

  test("ya montado, se abre en el momento", async () => {
    const lazy = new LazyDialog(loaded());
    const dialog = fakeDialog();
    lazy.instance = dialog;

    expect(await lazy.open()).toBe(true);
    expect(dialog.opened).toBe(1);
  });

  test("si la descarga falla, no queda pendiente: devuelve falso y no se abre al montarse", async () => {
    const lazy = new LazyDialog(failing());
    const dialog = fakeDialog();

    expect(await lazy.open()).toBe(false);
    lazy.instance = dialog;
    expect(dialog.opened).toBe(0);
  });

  /** Espera a que corran las promesas encadenadas (la descarga y el pedido). */
  const flush = () => new Promise(resolve => setTimeout(resolve, 0));
  const PENDING = Symbol("pendiente");
  const settled = promise => Promise.race([promise, flush().then(() => PENDING)]);

  test("un segundo pedido antes de montarse resuelve el primero con falso y abre una sola vez (pendiente 87)", async () => {
    // Arrange
    const lazy = new LazyDialog(loaded());
    const dialog = fakeDialog();

    // Act
    const first = lazy.open();
    await flush();
    const second = lazy.open();
    await flush();
    lazy.instance = dialog;

    // Assert
    expect(await settled(first)).toBe(false);
    expect(await settled(second)).toBe(true);
    expect(dialog.opened).toBe(1);
  });

  test("cancelar un pedido (el dictamen desapareció) lo resuelve con falso y no se abre al montarse", async () => {
    const lazy = new LazyDialog(loaded());
    const dialog = fakeDialog();

    const opening = lazy.open();
    await flush();
    lazy.cancel();
    lazy.instance = dialog;

    expect(await settled(opening)).toBe(false);
    expect(dialog.opened).toBe(0);
  });
});
