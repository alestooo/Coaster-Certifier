/** Utilidades de descarga e impresión. Solo se usan desde la interfaz. */

/** El enlace temporal de una descarga se libera después de que el navegador la toma. */
const REVOKE_DELAY_MS = 1000;

export function downloadBlob(filename: string, blob: Blob): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");

  anchor.href = url;
  anchor.download = filename;
  anchor.click();

  setTimeout(() => URL.revokeObjectURL(url), REVOKE_DELAY_MS);
}

export function downloadText(filename: string, text: string, mime = "text/plain"): void {
  downloadBlob(filename, new Blob([text], { type: `${mime};charset=utf-8` }));
}

export function downloadJson(filename: string, value: unknown): void {
  downloadText(filename, JSON.stringify(value, null, 2), "application/json");
}

export function downloadDataUrl(filename: string, dataUrl: string): void {
  const anchor = document.createElement("a");

  anchor.href = dataUrl;
  anchor.download = filename;
  anchor.click();
}

/** Nombre de archivo seguro con marca de tiempo. */
export function stampedName(base: string, extension: string): string {
  const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
  return `${base}-${stamp}.${extension}`;
}

/** Tiempo máximo que queda el documento de impresión si el navegador no avisa que terminó. */
const PRINT_CLEANUP_MS = 60_000;

/**
 * Imprime un documento HTML propio (el informe), no la ventana del taller:
 * lo carga en un marco fuera de la vista, espera sus imágenes y abre el
 * diálogo de impresión de ese marco.
 */
export function printDocument(html: string): Promise<void> {
  document.querySelectorAll("iframe[data-report-print]").forEach(frame => frame.remove());

  const frame = document.createElement("iframe");
  frame.dataset.reportPrint = "";
  frame.title = "Informe para imprimir";
  frame.tabIndex = -1;
  frame.setAttribute("aria-hidden", "true");
  Object.assign(frame.style, { position: "fixed", left: "-10000px", top: "0", width: "210mm", height: "297mm", border: "0" });

  return new Promise((resolve, reject) => {
    frame.addEventListener(
      "load",
      async () => {
        const view = frame.contentWindow;
        if (!view || !frame.contentDocument) {
          frame.remove();
          reject(new Error("No se pudo preparar el informe para imprimir."));
          return;
        }
        await Promise.all([...frame.contentDocument.images].map(image => image.decode().catch(() => undefined)));
        const remove = () => frame.remove();
        view.addEventListener("afterprint", remove, { once: true });
        setTimeout(remove, PRINT_CLEANUP_MS);
        view.focus();
        view.print();
        resolve();
      },
      { once: true }
    );
    frame.srcdoc = html;
    document.body.append(frame);
  });
}
