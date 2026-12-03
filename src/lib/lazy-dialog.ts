/**
 * Un diálogo que viaja aparte (la guía, el informe): `open()` lo descarga si
 * hace falta y lo abre, ya o apenas se monte. La plantilla le entrega la
 * instancia con `bind:this={dialog.instance}`.
 */
export interface Openable {
  open(): void;
}

export class LazyDialog {
  #module: { load(): Promise<unknown> };
  #instance: Openable | undefined;
  /** Pedido que espera a que el diálogo se monte. */
  #pending: (() => void) | null = null;

  constructor(module: { load(): Promise<unknown> }) {
    this.#module = module;
  }

  get instance(): Openable | undefined {
    return this.#instance;
  }

  set instance(value: Openable | undefined) {
    this.#instance = value;
    const pending = this.#pending;
    if (!value || !pending) return;
    this.#pending = null;
    pending();
  }

  /** Devuelve si quedó abierto; si la descarga falla, false (la plantilla muestra el aviso). */
  async open(): Promise<boolean> {
    try {
      await this.#module.load();
    } catch {
      return false;
    }

    if (this.#instance) {
      this.#instance.open();
      return true;
    }

    return new Promise(resolve => {
      this.#pending = () => {
        this.#instance?.open();
        resolve(true);
      };
    });
  }
}
