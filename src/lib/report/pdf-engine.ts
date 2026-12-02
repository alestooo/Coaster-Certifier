/**
 * El motor de PDF (pdfmake con la fuente Roboto). Pesa unos 800 KB
 * comprimido, así que va en su propio trozo y se descarga recién cuando
 * hace falta: ver `pdf.ts`.
 */
import pdfMake from "pdfmake/build/pdfmake.min.js";
import fonts from "pdfmake/build/vfs_fonts.js";

pdfMake.addVirtualFileSystem(fonts);

export function renderPdf(definition: object): Promise<Blob> {
  return pdfMake.createPdf(definition).getBlob();
}
