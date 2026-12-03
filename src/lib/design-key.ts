/**
 * La identidad de un diseño: un texto que es igual para dos configuraciones
 * con los mismos valores, aunque sus claves vengan en otro orden o un número
 * difiera solo en el redondeo (0,1 + 0,2 y 0,3). Identifica, no reemplaza: la
 * simulación siempre recibe la configuración, nunca `JSON.parse` de la clave.
 */

/** Cifras significativas con que se comparan los números. */
const SIGNIFICANT_DIGITS = 12;

function canonical(value: unknown): unknown {
  if (typeof value === "number") {
    if (!Number.isFinite(value)) return String(value);
    const rounded = Number(value.toPrecision(SIGNIFICANT_DIGITS));
    return rounded === 0 ? 0 : rounded;
  }
  if (Array.isArray(value)) return value.map(canonical);
  if (value === null || typeof value !== "object") return value;

  const source = value as Record<string, unknown>;
  const entries = Object.keys(source)
    .filter(key => source[key] !== undefined)
    .sort()
    .map(key => [key, canonical(source[key])] as const);
  return Object.fromEntries(entries);
}

/** JSON con las claves ordenadas en todos los niveles y los números a 12 cifras; los no finitos como texto. */
export function designKey(value: unknown): string {
  return JSON.stringify(canonical(value)) ?? "";
}
