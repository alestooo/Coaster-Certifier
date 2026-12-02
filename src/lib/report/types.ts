/**
 * El informe de certificación como documento, independiente de cómo se
 * dibuje: la hoja en pantalla, el PDF y la página web leen este mismo modelo.
 */
import type { RichText } from "./rich";

export type Tone = "ok" | "warn" | "bad" | "neutral";

export interface Kpi {
  label: string;
  value: string;
  detail: string;
  tone: Tone;
}

export interface Cell {
  text: RichText;
  tone?: "ok" | "warn" | "bad" | "muted";
  /** Columnas que ocupa (por defecto 1). */
  span?: number;
}

export interface Column {
  label: RichText;
  align?: "left" | "right";
}

/** Gráficas que lleva el informe, en el orden de las figuras. */
export type FigureKind = "load" | "speed" | "energy";

export type Block =
  | { kind: "paragraph"; text: RichText }
  | { kind: "list"; items: RichText[] }
  | { kind: "subheading"; text: string }
  | { kind: "definitions"; items: { term: RichText; value: RichText }[] }
  | { kind: "table"; columns: Column[]; rows: Cell[][] }
  | { kind: "figure"; chart: FigureKind; caption: string };

export interface Section {
  id: string;
  number: number;
  title: string;
  blocks: Block[];
}

export interface ReportDocument {
  title: string;
  design: string;
  verdict: { approved: boolean; label: "APROBADO" | "RECHAZADO"; headline: string };
  meta: { label: string; value: RichText }[];
  kpis: Kpi[];
  sections: Section[];
  footer: string;
  issuedAt: Date;
}

/** Imágenes PNG (data URL) de las figuras, cuando ya se dibujaron. */
export type ReportImages = Partial<Record<FigureKind, string>>;
