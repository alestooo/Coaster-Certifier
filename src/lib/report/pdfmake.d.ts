/** Lo que usa el taller de la versión para navegador de pdfmake 0.3. */
declare module "pdfmake/build/pdfmake.min.js" {
  interface PdfOutput {
    getBlob(): Promise<Blob>;
  }
  interface PdfMake {
    addVirtualFileSystem(files: Record<string, string>): void;
    createPdf(definition: object): PdfOutput;
  }
  const pdfMake: PdfMake;
  export default pdfMake;
}

declare module "pdfmake/build/vfs_fonts.js" {
  /** Las cuatro variantes de Roboto, en base64. */
  const files: Record<string, string>;
  export default files;
}
