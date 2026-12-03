/**
 * Los últimos resultados calculados, para no volver a calcularlos: una caché
 * de capacidad fija que, al llenarse, olvida el menos usado. Leer o escribir
 * una clave la renueva; `has` solo consulta.
 */
export class ResultCache<K, V> {
  readonly #capacity: number;
  /** El orden de inserción de un `Map` es el de uso: el primero es el menos usado. */
  readonly #entries = new Map<K, V>();

  constructor(capacity: number) {
    if (!Number.isInteger(capacity) || capacity < 1) {
      throw new RangeError(`La capacidad de la caché debe ser un entero mayor o igual que 1 (es ${capacity}).`);
    }
    this.#capacity = capacity;
  }

  get size(): number {
    return this.#entries.size;
  }

  has(key: K): boolean {
    return this.#entries.has(key);
  }

  get(key: K): V | undefined {
    if (!this.#entries.has(key)) return undefined;
    const value = this.#entries.get(key) as V;
    this.#entries.delete(key);
    this.#entries.set(key, value);
    return value;
  }

  set(key: K, value: V): void {
    this.#entries.delete(key);
    this.#entries.set(key, value);
    while (this.#entries.size > this.#capacity) {
      const oldest = this.#entries.keys().next().value as K;
      this.#entries.delete(oldest);
    }
  }

  clear(): void {
    this.#entries.clear();
  }
}
