/**
 * Capas del dibujo que se prenden y apagan desde «Vista» (lienzo, arriba a
 * la derecha). Son de la vista, no de la simulación: no cambian el dictamen.
 * Lo elegido se recuerda en el navegador.
 */
import type { KeyValueStorage } from "./browser-storage";

export interface ViewLayers {
  /** Franja de fuerza g sobre la vía. */
  ribbon: boolean;
  /** Nombres de los tramos. */
  sections: boolean;
  /** Estela del tren hasta el cabezal. */
  trail: boolean;
  /** Flechas de las fuerzas sobre el carro delantero. */
  forces: boolean;
  /** Medidor semicircular de fuerza g. */
  gauge: boolean;
  /** Cielo, colinas, árboles y feria. */
  scenery: boolean;
}

export const DEFAULT_VIEW_LAYERS: Readonly<ViewLayers> = Object.freeze({
  ribbon: true,
  sections: true,
  trail: true,
  forces: false,
  gauge: false,
  scenery: true
});

export const VIEW_LAYERS_STORAGE_KEY = "coaster-certifier:vista";

/** Filas del panel, en el orden del diseño. */
export const VIEW_LAYER_ROWS: readonly { key: keyof ViewLayers; label: string }[] = Object.freeze([
  { key: "ribbon", label: "Franja de fuerza g" },
  { key: "sections", label: "Nombres de tramos" },
  { key: "trail", label: "Estela del tren" },
  { key: "forces", label: "Flechas de fuerzas" },
  { key: "gauge", label: "Medidor de fuerza g" },
  { key: "scenery", label: "Paisaje" }
]);

const KEYS = Object.keys(DEFAULT_VIEW_LAYERS) as (keyof ViewLayers)[];

/** Lo guardado, clave por clave (un booleano gana); lo roto, ajeno o ilegible vuelve al valor por defecto. */
export function loadViewLayers(storage: Pick<KeyValueStorage, "getItem"> | null): ViewLayers {
  const saved = readSaved(storage);
  return Object.fromEntries(KEYS.map(key => [key, typeof saved[key] === "boolean" ? saved[key] : DEFAULT_VIEW_LAYERS[key]])) as unknown as ViewLayers;
}

function readSaved(storage: Pick<KeyValueStorage, "getItem"> | null): Record<string, unknown> {
  try {
    const parsed: unknown = JSON.parse(storage?.getItem(VIEW_LAYERS_STORAGE_KEY) ?? "null");
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : {};
  } catch {
    // Valor de otra versión o editado a mano: se ignora y quedan los valores por defecto.
    return {};
  }
}

/**
 * Recuerda lo elegido. Si el navegador no deja guardar (modo privado, cuota),
 * la elección vale igual para esta sesión: no hay nada que avisar.
 */
export function saveViewLayers(storage: Pick<KeyValueStorage, "setItem"> | null, layers: ViewLayers): void {
  try {
    storage?.setItem(VIEW_LAYERS_STORAGE_KEY, JSON.stringify(layers));
  } catch {
    // Ver arriba: sin almacenamiento, la vista no se recuerda entre visitas.
  }
}

/** Opciones del dibujo de cada capa (la franja se arma aparte, con el recorrido auditado). */
export function renderLayerOptions(layers: ViewLayers): { showTrail: boolean; showForces: boolean; showSections: boolean; showGauge: boolean; showScenery: boolean } {
  return {
    showTrail: layers.trail,
    showForces: layers.forces,
    showSections: layers.sections,
    showGauge: layers.gauge,
    showScenery: layers.scenery
  };
}
