import { describe, test, expect } from "vitest";
import { SHORTCUTS, modifierKey } from "../src/lib/shortcuts.ts";

describe("Atajos de teclado", () => {
  test("el diálogo lista los atajos que atiende el taller", () => {
    // Arrange
    const keys = SHORTCUTS.flatMap(shortcut => shortcut.keys);
    const combos = SHORTCUTS.map(shortcut => shortcut.keys.join("+"));

    // Assert
    for (const key of ["Espacio", "Esc", "Doble clic", "Enter", "Supr"]) expect(keys).toContain(key);
    expect(combos).toContain("MOD+Z");
    expect(combos).toContain("MOD+Shift+Z");
    expect(SHORTCUTS.every(shortcut => shortcut.action.length > 0)).toBe(true);
  });

  test("en Mac el modificador es ⌘", () => {
    expect(modifierKey("MacIntel")).toBe("⌘");
    expect(modifierKey("iPhone")).toBe("⌘");
    expect(modifierKey("Win32")).toBe("Ctrl");
    expect(modifierKey("Linux x86_64")).toBe("Ctrl");
  });
});
