/** Lo que se le cuenta a la persona sobre una descarga: que se está preparando, que está lista o que falló. */
export type DownloadNotice =
  | { kind: "progress"; message: string }
  | { kind: "success"; message: string }
  | { kind: "error"; message: string; retry: () => void };

/** Lo que dura el aviso de una descarga lista (ms). */
export const DOWNLOAD_DONE_MS = 4000;

/** «No se pudo generar el PDF. Revisá la conexión…» → título (la primera oración) y detalle (el resto). */
export function noticeParts(message: string): { title: string; detail: string[] } {
  const [title, ...rest] = message.split(/(?<=\.)\s+/);
  return { title: title ?? message, detail: rest.length ? [rest.join(" ")] : [] };
}
