/**
 * El motor del PDF (pdfmake y sus fuentes Roboto, unos 800 KB comprimidos)
 * se carga como dos scripts clásicos, tal como los publica pdfmake. Así no
 * pasa por el empaquetador: sus ayudantes de CommonJS no terminan dentro de
 * este archivo enorme, que el taller tendría que descargar para arrancar.
 */

/** Lo que usa el taller de la versión para navegador de pdfmake 0.3. */
export interface PdfMake {
  createPdf(definition: object): { getBlob(): Promise<Blob> };
}

export interface PdfEngineDeps {
  /** pdfmake primero y sus fuentes después: las fuentes se registran en `window.pdfMake`. */
  urls: readonly string[];
  loadScript: (url: string) => Promise<void>;
  /** El motor ya cargado (`window.pdfMake`), o nada. */
  engine: () => PdfMake | undefined;
}

export interface PdfEngine {
  /** Carga una sola vez; si falla, el próximo intento vuelve a pedir los archivos. */
  load(): Promise<PdfMake>;
}

const MISSING = "No se pudo cargar el motor del PDF.";

export function createPdfEngine(deps: PdfEngineDeps): PdfEngine {
  let ready: Promise<PdfMake> | null = null;

  function attempt(): Promise<PdfMake> {
    return Promise.all(deps.urls.map(url => deps.loadScript(url))).then(() => {
      const engine = deps.engine();
      if (!engine) throw new Error(MISSING);
      return engine;
    });
  }

  return {
    load() {
      if (!ready) {
        const current = attempt();
        ready = current;
        current.catch(() => {
          if (ready === current) ready = null;
        });
      }
      return ready;
    }
  };
}

/**
 * Agrega un script clásico. Se descargan en paralelo pero se ejecutan en el
 * orden en que se agregan (`async = false`). Un script que falló se vuelve a
 * pedir con un elemento nuevo: el navegador no recuerda los fallos.
 */
export function loadScript(url: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = url;
    script.async = false;
    script.onload = () => {
      script.remove();
      resolve();
    };
    script.onerror = () => {
      script.remove();
      reject(new Error(`No se pudo descargar ${url}`));
    };
    document.head.append(script);
  });
}
