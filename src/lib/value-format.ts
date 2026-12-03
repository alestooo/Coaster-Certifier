/**
 * Decimales de los valores de diseño: cada uno con los del paso de su campo
 * (H 0,5 → 1; R 0,25 → 2; d_f 1 → 0), en el panel, las manijas, el dictamen,
 * el informe y el lienzo. Una sola fuente para que el mismo valor no se lea
 * «5 g» en un lado y «5,0 g» en otro. Un valor fuera del paso (una corrección,
 * el optimizador, un JSON) se lee con los decimales que tiene, como en su
 * campo: «43,48 m» en todos lados, nunca «43 m» junto a un 43,1 medido.
 */
import { fieldByKey } from "./field-definitions";
import { POWER, ACCELERATION, DAMPING, END } from "./element-values";
import { decimalsFor, shownDecimals } from "./ui/slider-scale";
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

/**
 * Decimales con que se muestra un valor de diseño: los de su paso (2 si no se
 * conoce); con el valor, también los que tenga de más («30,25» con paso 0,5).
 */
export function valueDecimals(key: string, value?: number): number {
  const step = stepOf(key);
  if (step === undefined) return FALLBACK_DECIMALS;
  return value === undefined ? decimalsFor(step) : shownDecimals(value, step);
}

/** Valor con los decimales de su paso (o los que tenga de más), el signo «−» y la unidad (si hay). */
export function formatStepped(value: number, spec: { step: number; unit?: string }): string {
  const text = formatSigned(value, shownDecimals(value, spec.step));
  return spec.unit ? `${text} ${spec.unit}` : text;
}

/** Valor de diseño con los decimales de su paso y su unidad (la del campo si no se da otra): «5,0 g», «30 m». */
export function formatValue(key: string, value: number, unit?: string): string {
  const shownUnit = unit ?? fieldByKey(key)?.unit ?? ELEMENT_FIELDS[key]?.unit ?? "";
  const text = formatSigned(value, valueDecimals(key, value));
  return shownUnit ? `${text} ${shownUnit}` : text;
}

/** Precisión fija de una magnitud medida, por unidad: g con 2 decimales, N enteros, el resto con 1. */
const MEASURED_DECIMALS: Readonly<Record<string, number>> = Object.freeze({ g: 2, N: 0 });
const MEASURED_DEFAULT_DECIMALS = 1;

export function measuredDecimals(unit: string): number {
  return MEASURED_DECIMALS[unit] ?? MEASURED_DEFAULT_DECIMALS;
}

/**
 * Decimales de la distancia de detención frente al largo disponible: los de
 * una distancia medida, o los del largo si tiene más («43,10 m de 43,48 m»).
 */
export function stopDecimals(available: number): number {
  return Math.max(measuredDecimals("m"), valueDecimals("brakingLength", available));
}
