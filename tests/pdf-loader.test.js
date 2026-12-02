import { describe, test, expect } from "vitest";
import { createPdfEngine } from "../src/lib/report/pdf-loader";

const URLS = ["/assets/pdfmake.min.js", "/assets/vfs_fonts.js"];
const ENGINE = { createPdf: () => ({ getBlob: async () => new Blob() }) };

/** Cargador falso: anota cada pedido; `failing` dice qué URL falla en el próximo intento. */
function fakeScripts(failing = new Set()) {
  const requested = [];
  let loaded = false;
  return {
    requested,
    failing,
    loadScript: async url => {
      requested.push(url);
      if (failing.has(url)) {
        failing.delete(url);
        throw new Error(`sin red: ${url}`);
      }
      loaded = true;
    },
    engine: () => (loaded ? ENGINE : undefined)
  };
}

describe("Motor del PDF como scripts clásicos (sin pasar por el empaquetador)", () => {
  test("pide pdfmake y sus fuentes juntos, en orden, una sola vez aunque se pida dos veces", async () => {
    const scripts = fakeScripts();
    const engine = createPdfEngine({ urls: URLS, loadScript: scripts.loadScript, engine: scripts.engine });
    const [first, second] = await Promise.all([engine.load(), engine.load()]);
    expect(first).toBe(ENGINE);
    expect(second).toBe(ENGINE);
    expect(scripts.requested).toEqual(URLS);
  });

  test("si una descarga falla, el próximo intento vuelve a pedir los dos archivos", async () => {
    const scripts = fakeScripts(new Set([URLS[1]]));
    const engine = createPdfEngine({ urls: URLS, loadScript: scripts.loadScript, engine: scripts.engine });
    await expect(engine.load()).rejects.toThrow("sin red");
    await expect(engine.load()).resolves.toBe(ENGINE);
    expect(scripts.requested).toEqual([...URLS, ...URLS]);
  });

  test("si los archivos llegan pero el motor no aparece, falla con un mensaje claro y se puede reintentar", async () => {
    let calls = 0;
    const engine = createPdfEngine({ urls: URLS, loadScript: async () => {}, engine: () => (++calls > 1 ? ENGINE : undefined) });
    await expect(engine.load()).rejects.toThrow("No se pudo cargar el motor del PDF.");
    await expect(engine.load()).resolves.toBe(ENGINE);
  });
});
