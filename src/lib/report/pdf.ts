/**
 * El informe en PDF. El motor se descarga bajo demanda y una sola vez; si
 * la descarga falla (sin red), el próximo intento la repite en lugar de
 * repetir el error.
 */
import { LazyModule } from "../lazy-module.svelte";
import { pdfDefinition } from "./pdf-definition";
import type { ReportDocument, ReportImages } from "./types";

const engine = new LazyModule(() => import("./pdf-engine"));

/** Descarga el motor sin esperarlo (al abrir el Dictamen o el informe). Un fallo se reintenta al pedir el PDF. */
export function preloadPdf(): void {
  engine.load().catch(() => undefined);
}

export async function reportPdfBlob(doc: ReportDocument, images: ReportImages): Promise<Blob> {
  const { renderPdf } = await engine.load();
  return renderPdf(pdfDefinition(doc, images));
}
