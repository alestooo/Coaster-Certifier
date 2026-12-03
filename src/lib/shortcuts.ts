/**
 * Atajos de teclado del taller, para el diálogo «Atajos de teclado» del
 * botón (?). `MOD` es el modificador del sistema (Ctrl, o ⌘ en Mac): el
 * taller acepta los dos (`ctrlKey || metaKey`).
 */
export interface Shortcut {
  keys: readonly string[];
  /** Dónde vale, si no es en todo el taller. */
  where?: string;
  action: string;
}

/** Marcador del modificador del sistema en `keys` y en `action`. */
export const MOD = "MOD";

export const SHORTCUTS: readonly Shortcut[] = Object.freeze([
  { keys: ["Espacio"], action: "Reproducir o pausar" },
  { keys: [MOD, "Z"], action: "Deshacer" },
  { keys: [MOD, "Shift", "Z"], action: `Rehacer (también ${MOD} + Y)` },
  { keys: ["Esc"], action: "Cerrar el menú, el problema o el panel abierto" },
  { keys: ["Doble clic"], where: "en la vía", action: "Agregar un punto" },
  { keys: ["←", "↑", "→", "↓"], where: "en una manija", action: "Moverla 1 m o un paso; con Shift, × 10" },
  { keys: ["Enter"], where: "en una manija", action: "Elegir su elemento; en A, v₀ y F, escribir el valor" },
  { keys: ["Supr"], where: "en un punto", action: "Borrarlo" },
  { keys: ["←", "→"], where: "en la línea de tiempo", action: "±1 s; RePág y AvPág, ±5 s; Inicio y Fin" }
]);

/** El modificador que se muestra: ⌘ en los sistemas de Apple, Ctrl en los demás. */
/** Una combinación como la escribe el diálogo de atajos: «⌘ + Shift + Z». */
export function shortcutText(keys: readonly string[], modifier: string): string {
  return keys.map(key => (key === MOD ? modifier : key)).join(" + ");
}

export function modifierKey(platform: string): "⌘" | "Ctrl" {
  return /Mac|iPhone|iPad/.test(platform) ? "⌘" : "Ctrl";
}
