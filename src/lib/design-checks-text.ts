import { formatNumber } from "../ui/format";
import { valueDecimals } from "./value-format";
import type { Verdict } from "./types";

export type DesignCheck = Verdict["designChecks"][number];

/**
 * Cómo se escribe la comparación de cada condición (unidad y palabras). Los
 * dos lados van con los decimales del valor de diseño que se compara: las
 * alturas como H, la desaceleración como a_f, la compresión como x_máx y los
 * radios como R.
 */
const DETAIL: { prefix: string; write: (actual: string, limit: string, check: DesignCheck) => string; digits: number }[] = [
  { prefix: "loop-", digits: valueDecimals("initialHeight"), write: (actual, limit) => `${actual} m frente a ${limit} m requeridos` },
  { prefix: "crest-", digits: valueDecimals("hillHeight"), write: (actual, limit) => `${actual} m frente a ${limit} m de la cresta` },
  { prefix: "brake-capacity", digits: 1, write: (actual, limit) => `v_E² ideal ${actual} m²/s² frente a ${limit} m²/s² disponibles` },
  { prefix: "brake-comfort", digits: valueDecimals("brakeDeceleration"), write: (actual, limit) => `${actual} m/s² frente a ${limit} m/s²` },
  { prefix: "spring-capacity", digits: valueDecimals("maxCompression"), write: (actual, limit) => `${actual} m frente a ${limit} m permitidos` },
  {
    prefix: "car-radius",
    digits: valueDecimals("loopTopRadius"),
    write: (actual, limit, check) => `${actual} m en ${check.where} frente a ${limit} m mínimos en curvas ${check.curve === "convex" ? "convexas" : "cóncavas"}`
  }
];

/**
 * Nombre y detalle de una condición de diseño, con coma decimal. La física
 * entrega los números (`actual`, `limit`); el texto con punto queda para el
 * script headless.
 */
export function designCheckText(check: DesignCheck): { name: string; detail: string } {
  const rule = DETAIL.find(candidate => check.id.startsWith(candidate.prefix));
  if (!rule || !Number.isFinite(check.actual)) return { name: check.name, detail: check.detail };

  return {
    name: check.name,
    detail: rule.write(formatNumber(check.actual, rule.digits), formatNumber(check.limit, rule.digits), check)
  };
}
