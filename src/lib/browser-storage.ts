/** Lo que se usa del almacenamiento del navegador (las pruebas pasan uno falso). */
export type KeyValueStorage = Pick<Storage, "getItem" | "setItem">;

/** El almacenamiento del navegador, o null si no hay (o está bloqueado, como en algunos modos privados). */
export function browserStorage(): KeyValueStorage | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}
