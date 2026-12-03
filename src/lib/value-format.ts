/**
 * Decimales de los valores de diseño: cada uno con los del paso de su campo
 * (H 0,5 → 1; R 0,25 → 2; d_f 1 → 0), en el panel, las manijas, el dictamen,
 * el informe y el lienzo. Una sola fuente para que el mismo valor no se lea
 * «5 g» en un lado y «5,0 g» en otro.
 */
import { fieldByKey } from "./field-definitions";
import { POWER, ACCELERATION, DAMPING, END } from "./element-values";
import { decimalsFor } from "./ui/slider-scale";
import { formatSigned } from "../ui/format";

/** Valores sin definición de campo: los de los elementos y el ancho del trazado (la x del final). */
export const ELEMENT_FIELDS: Readonly<Record<string, { symbol: string; step: number; unit?: string }>> = Object.freeze({
  boosterPower: POWER,
  boosterAcceleration: ACCELERATION,
  trimDamping: DAMPING,
  trackWidth: { symbol: "W", step: END.step, unit: END.unit }
});

/** Decimales si no se conoce el paso del valor. */
const FALLBACK_DECIMALS = 2;

/** Paso con que se edita un valor de diseño (campo o elemento), o undefined. */
export function stepOf(key: string): number | undefined {
  return fieldByKey(key)?.step ?? ELEMENT_FIELDS[key]?.step;
}

/** Decimales con que se muestra un valor de diseño: los de su paso, o 2 si no se conoce. */
export function valueDecimals(key: string): number {
  const step = stepOf(key);
  return step === undefined ? FALLBACK_DECIMALS : decimalsFor(step);
}

/** Valor con los decimales de un paso, el signo «−» y la unidad (si hay). */
export function formatStepped(value: number, spec: { step: number; unit?: string }): string {
  const text = formatSigned(value, decimalsFor(spec.step));
  return spec.unit ? `${text} ${spec.unit}` : text;
}

/** Valor de diseño con los decimales de su paso y su unidad (la del campo si no se da otra): «5,0 g», «30 m». */
export function formatValue(key: string, value: number, unit?: string): string {
  const shownUnit = unit ?? fieldByKey(key)?.unit ?? ELEMENT_FIELDS[key]?.unit ?? "";
  const text = formatSigned(value, valueDecimals(key));
  return shownUnit ? `${text} ${shownUnit}` : text;
}
