/**
 * ZIP de varias descargas (gráficas, o todo junto). fflate se descarga la
 * primera vez que hace falta; si falla, el próximo intento la repite.
 */
import type { Zippable } from "fflate";
import { LazyModule } from "../lazy-module.svelte";

export interface BundleFile {
  name: string;
  data: Uint8Array | string;
}

const zipper = new LazyModule(() => import("fflate"));

/** Lo que ya viene comprimido (PNG, PDF) se guarda tal cual. */
const STORED = /\.(png|pdf|zip)$/i;
const TEXT_LEVEL = 6;

export async function zipFiles(files: readonly BundleFile[]): Promise<Uint8Array> {
  const { zipSync, strToU8 } = await zipper.load();
  const entries: Zippable = {};
  for (const file of files) {
    const bytes = typeof file.data === "string" ? strToU8(file.data) : file.data;
    entries[file.name] = [bytes, { level: STORED.test(file.name) ? 0 : TEXT_LEVEL }];
  }
  return zipSync(entries);
}

/** Bytes de una data URL en base64 (las imágenes de las gráficas). */
export function dataUrlBytes(dataUrl: string): Uint8Array {
  const base64 = dataUrl.slice(dataUrl.indexOf(",") + 1);
  return Uint8Array.from(atob(base64), character => character.charCodeAt(0));
}
