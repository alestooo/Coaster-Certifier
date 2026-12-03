/**
 * Los pedidos de escena del recorrido guiado. Cada paso pide armar la suya;
 * solo sigue la última vigente: al cambiar de paso o cerrar el recorrido, las
 * anteriores se descartan y no miden ni mueven el foco. Si una escena falla,
 * se avisa y el paso se muestra igual (la tarjeta va donde entre).
 */
export class SceneRequests {
  #current = 0;

  /**
   * Arma la escena y, si el pedido sigue vigente, llama a `ready`. `ready`
   * recibe cómo preguntar si sigue vigente, para lo que espera (un cuadro).
   */
  async run(arm: () => Promise<void>, ready: (isCurrent: () => boolean) => void, failed: (error: unknown) => void): Promise<void> {
    const mine = ++this.#current;
    const isCurrent = () => mine === this.#current;

    try {
      await arm();
    } catch (error) {
      if (isCurrent()) failed(error);
    }

    if (isCurrent()) ready(isCurrent);
  }

  /** Descarta el pedido en curso (el recorrido se cerró o cambió de paso). */
  cancel(): void {
    this.#current += 1;
  }
}

/**
 * Lo que dice la tarjeta si la escena de un paso no se pudo armar: lo que
 * explica puede no estar a la vista, pero el recorrido sigue.
 */
export function sceneFailureNote(title: string): string {
  return `No se pudo mostrar «${title}» en la pantalla. Podés seguir con «Siguiente» o volver a abrir el recorrido desde la Ayuda.`;
}
