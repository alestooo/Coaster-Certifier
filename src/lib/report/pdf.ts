/**
 * El informe en PDF. El motor (pdfmake y sus fuentes) se descarga bajo
 * demanda y una sola vez, como scripts aparte (ver `pdf-loader.ts`); si la
 * descarga falla (sin red), el próximo intento la repite.
 */
import pdfmakeUrl from "pdfmake/build/pdfmake.min.js?url";
import fontsUrl from "pdfmake/build/vfs_fonts.js?url";
import { createPdfEngine, loadScript, type PdfMake } from "./pdf-loader";
import { pdfDefinition } from "./pdf-definition";
import type { ReportDocument, ReportImages } from "./types";

const engine = createPdfEngine({
  urls: [pdfmakeUrl, fontsUrl],
  loadScript,
  engine: () => (window as Window & { pdfMake?: PdfMake }).pdfMake
});

/** Descarga el motor sin esperarlo (al abrir el Dictamen). Un fallo se reintenta al pedir el PDF. */
export function preloadPdf(): void {
  engine.load().catch(() => undefined);
}

export async function reportPdfBlob(doc: ReportDocument, images: ReportImages): Promise<Blob> {
  const pdfMake = await engine.load();
  return pdfMake.createPdf(pdfDefinition(doc, images)).getBlob();
}
