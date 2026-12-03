/** Formato numérico en español de Costa Rica para la interfaz. */

/** Signo menos tipográfico (U+2212), el de los textos de física. */
const MINUS = "−";

const formatters = new Map<number, Intl.NumberFormat>();

export function formatNumber(value: number | null | undefined, digits = 2): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return "—";

  let formatter = formatters.get(digits);

  if (!formatter) {
    // «negative»: lo que redondea a cero sale sin signo («0,00», no «-0,00»).
    formatter = new Intl.NumberFormat("es-CR", {
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
      signDisplay: "negative"
    });
    formatters.set(digits, formatter);
  }

  return formatter.format(value).replace("-", MINUS);
}

export function formatWithUnit(value: number | null | undefined, unit: string, digits = 2): string {
  const text = formatNumber(value, digits);
  return unit ? `${text} ${unit}` : text;
}

export function formatSeconds(value: number | null | undefined): string {
  return formatWithUnit(value, "s", 3);
}

export function kmh(metersPerSecond: number): number {
  return metersPerSecond * 3.6;
}

/** Un número con coma o punto decimal (sin exponente ni separador de miles). */
const DECIMAL = /^-?(?:\d+(?:[.,]\d*)?|[.,]\d+)$/;
const J_PER_KJ = 1000;

/**
 * Número escrito por una persona: acepta coma o punto decimal y el signo «−».
 * Devuelve null si no es un número legible (vacío, letras, exponentes, dos comas).
 */
export function parseDecimal(text: string): number | null {
  const normalized = text.trim().replaceAll(MINUS, "-").replace(/\s+/g, "");
  if (!DECIMAL.test(normalized)) return null;

  const value = Number(normalized.replace(",", "."));
  if (!Number.isFinite(value)) return null;
  return value === 0 ? 0 : value;
}

/** Igual que `formatNumber` (que ya usa el signo menos tipográfico); queda por los llamados que lo nombran. */
export function formatSigned(value: number, digits = 2): string {
  return formatNumber(value, digits);
}

/** Rapidez: m/s como dato principal (unidad del modelo) y km/h como referencia. */
export function formatSpeed(metersPerSecond: number): { main: string; secondary: string } {
  return { main: formatWithUnit(metersPerSecond, "m/s", 1), secondary: formatWithUnit(kmh(metersPerSecond), "km/h", 0) };
}

/** Energía en kJ, la unidad de la interfaz (el CSV sigue en J). */
export function formatEnergy(joules: number | null | undefined, digits = 1): string {
  return formatWithUnit(joules === null || joules === undefined ? joules : joules / J_PER_KJ, "kJ", digits);
}

/** Letras y dígitos de un subíndice (la misma regla que `rich`): «·A» ya no es parte de «C_d·A». */
const SUBSCRIPT = /^[\p{L}0-9]+/u;

/**
 * Separa el símbolo del anexo en base, subíndice y lo que sigue: «h_L» → h
 * con subíndice L; «C_d·A» → C con subíndice d y «·A» normal.
 */
export function symbolParts(symbol: string): { base: string; sub?: string; rest?: string } {
  const separator = symbol.indexOf("_");
  if (separator <= 0) return { base: symbol };

  const after = symbol.slice(separator + 1);
  const sub = SUBSCRIPT.exec(after)?.[0] ?? after;
  const rest = after.slice(sub.length);
  return rest ? { base: symbol.slice(0, separator), sub, rest } : { base: symbol.slice(0, separator), sub };
}

const SUPERSCRIPT_DIGITS = "⁰¹²³⁴⁵⁶⁷⁸⁹";

/** Notación científica con coma: 0,0502 → «5,02·10⁻²» (exponente en superíndice). */
export function formatScientific(value: number, digits = 2): string {
  if (value === 0) return "0";

  const [mantissa, exponent] = value.toExponential(digits).split("e");
  const power = Number(exponent);
  const sign = power < 0 ? "⁻" : "";
  const superscript = String(Math.abs(power)).replace(/\d/g, digit => SUPERSCRIPT_DIGITS[Number(digit)]);

  return `${formatSigned(Number(mantissa), digits)}·10${sign}${superscript}`;
}
