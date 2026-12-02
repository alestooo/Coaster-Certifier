/** Lo que se le cuenta a la persona sobre una descarga: que se está preparando, o que falló. */
export type DownloadNotice =
  | { kind: "progress"; message: string }
  | { kind: "error"; message: string; retry: () => void };
