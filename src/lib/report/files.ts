/**
 * Nombres de los archivos descargados: qué son, de qué diseño y cuándo
 * («informe-trazado-del-anexo-2026-12-02-0905.pdf»). Se ordenan solos por
 * fecha y son seguros en cualquier sistema de archivos.
 */
export type FileKind = "pdf" | "html" | "csv" | "json" | "charts" | "all";

const MAX_SLUG_LENGTH = 60;
const EMPTY_SLUG = "diseno";

/** Sin tildes, en minúsculas y con guiones: «Diseño basado en «Loop»» → «diseno-basado-en-loop». */
export function fileSlug(name: string): string {
  const slug = name
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, MAX_SLUG_LENGTH)
    .replace(/-+$/, "");
  return slug || EMPTY_SLUG;
}

const two = (value: number) => String(value).padStart(2, "0");

/** «2026-12-02-0905», en hora local. */
export function fileStamp(date: Date): string {
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}-${two(date.getHours())}${two(date.getMinutes())}`;
}

const PATTERNS: Record<FileKind, [prefix: string, extension: string]> = {
  pdf: ["informe", "pdf"],
  html: ["informe", "html"],
  csv: ["datos", "csv"],
  json: ["dictamen", "json"],
  charts: ["graficas", "zip"],
  all: ["coaster-certifier", "zip"]
};

export function reportFileName(kind: FileKind, design: string, date: Date): string {
  const [prefix, extension] = PATTERNS[kind];
  return `${prefix}-${fileSlug(design)}-${fileStamp(date)}.${extension}`;
}

export function chartFileName(kind: string, design: string, date: Date): string {
  return `grafica-${kind}-${fileSlug(design)}-${fileStamp(date)}.png`;
}
