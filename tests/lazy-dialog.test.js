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
});
