/**
 * El informe como definición de pdfmake: A4, márgenes de 18 mm, encabezado
 * desde la segunda página, pie con «página n de m», tablas que repiten su
 * fila de títulos y títulos que nunca quedan solos al pie de una hoja.
 *
 * Es pura (no carga pdfmake): se prueba en Node y el navegador la pasa al
 * motor que se descarga bajo demanda.
 */
import type { Block, Cell, Kpi, ReportDocument, ReportImages, Section } from "./types";
import type { RichText } from "./rich";
import { REPORT_AUTHORS } from "./model";

/** Medidas en puntos (1 mm ≈ 2,83 pt). A4 mide 595 × 842 pt. */
export const PDF_LAYOUT = Object.freeze({
  pageSize: "A4",
  /** Izquierda, arriba, derecha, abajo: 18 mm a los lados; arriba y abajo dejan lugar al encabezado y al pie. */
  margins: Object.freeze([51, 60, 51, 56]) as readonly [number, number, number, number],
  contentWidth: 493
});

/**
 * Colores de los tokens del sistema de diseño (`src/styles/tokens.css`),
 * copiados porque el PDF no lee CSS. Una prueba verifica que coincidan.
 */
export const PDF_COLORS = Object.freeze({
  "--text": "#2d2140",
  "--text-soft": "#5f4a75",
  "--muted": "#8a789a",
  "--border": "#e6ddef",
  "--surface-muted": "#efe8f7",
  "--primary": "#7a4bc6",
  "--primary-strong": "#5f329a",
  "--success-text": "#1f7a57",
  "--success-soft": "#e3f5ec",
  "--warn-text": "#8a5a12",
  "--warn-soft": "#fff4e0",
  "--danger-text": "#9d2a39",
  "--danger-soft": "#fde6ea"
});

const color = (token: keyof typeof PDF_COLORS) => PDF_COLORS[token];

const TONE_TEXT = { ok: color("--success-text"), warn: color("--warn-text"), bad: color("--danger-text"), neutral: color("--text"), muted: color("--muted") };
const TONE_FILL = { ok: color("--success-soft"), warn: color("--warn-soft"), bad: color("--danger-soft"), neutral: color("--surface-muted") };

/** Tablas anchas (más de seis columnas) usan letra más chica para entrar en la hoja. */
const WIDE_TABLE_COLUMNS = 6;

type Node = Record<string, unknown>;
type PdfRun = { text: string; sub?: true; sup?: true; italics?: true };

/** Texto con formato de pdfmake: `sub`, `sup` e `italics`. */
export function runsToPdf(text: RichText): PdfRun[] {
  return text.map(run => {
    const piece: PdfRun = { text: run.text };
    if (run.sub) piece.sub = true;
    if (run.sup) piece.sup = true;
    if (run.italic) piece.italics = true;
    return piece;
  });
}

/** Líneas horizontales finas entre filas; ninguna vertical. */
const DATA_LAYOUT = {
  hLineWidth: (row: number, node: { table: { body: unknown[] } }) => (row === 0 || row === node.table.body.length ? 0.8 : row === 1 ? 0.8 : 0.4),
  vLineWidth: () => 0,
  hLineColor: (row: number) => (row <= 1 ? color("--text-soft") : color("--border")),
  paddingLeft: (column: number) => (column === 0 ? 0 : 4),
  paddingRight: () => 4,
  paddingTop: () => 2.5,
  paddingBottom: () => 2.5
};

const PLAIN_LAYOUT = {
  hLineWidth: () => 0,
  vLineWidth: () => 0,
  paddingLeft: () => 0,
  paddingRight: () => 8,
  paddingTop: () => 1.5,
  paddingBottom: () => 1.5
};

const KPI_LAYOUT = {
  hLineWidth: () => 0,
  vLineWidth: (column: number, node: { table: { widths: unknown[] } }) => (column === 0 || column === node.table.widths.length ? 0 : 4),
  vLineColor: () => "#ffffff",
  paddingLeft: () => 7,
  paddingRight: () => 7,
  paddingTop: () => 6,
  paddingBottom: () => 6
};

/** Los números (columnas a la derecha) no se parten: «10,821 s» queda en una línea. */
function cell(value: Cell, align: "left" | "right" | undefined): Node {
  const node: Node = { text: runsToPdf(value.text), alignment: align ?? "left", noWrap: align === "right" };
  if (value.tone) node.color = TONE_TEXT[value.tone];
  if (value.tone === "muted") node.italics = true;
  if (value.tone === "bad" || value.tone === "ok" || value.tone === "warn") node.bold = true;
  return node;
}

/** Una fila con celdas que ocupan varias columnas: pdfmake pide celdas vacías detrás. */
function row(cells: Cell[], aligns: ("left" | "right" | undefined)[]): Node[] {
  const out: Node[] = [];
  for (const value of cells) {
    const span = value.span ?? 1;
    const node = cell(value, span > 1 ? "left" : aligns[out.length]);
    if (span > 1) node.colSpan = span;
    out.push(node, ...Array.from({ length: span - 1 }, () => ({})));
  }
  return out;
}

function tableNode(block: Extract<Block, { kind: "table" }>): Node {
  const aligns = block.columns.map(column => column.align);
  const header = block.columns.map(column => ({ text: runsToPdf(column.label), style: "tableHeader", alignment: column.align ?? "left", noWrap: column.align === "right" }));
  return {
    style: "dataTable",
    fontSize: block.columns.length > WIDE_TABLE_COLUMNS ? 7.5 : 8.5,
    margin: [0, 2, 0, 8],
    table: {
      headerRows: 1,
      dontBreakRows: true,
      widths: block.columns.map(column => (column.align === "right" ? "auto" : "*")),
      body: [header, ...block.rows.map(cells => row(cells, aligns))]
    },
    layout: DATA_LAYOUT
  };
}

function blockNode(block: Block, images: ReportImages): Node {
  switch (block.kind) {
    case "paragraph":
      return { text: runsToPdf(block.text), margin: [0, 0, 0, 6] };
    case "list":
      return { ul: block.items.map(item => ({ text: runsToPdf(item), margin: [0, 0, 0, 2] })), margin: [0, 0, 0, 6], markerColor: color("--primary") };
    case "subheading":
      return { text: block.text, style: "h3", headlineLevel: 2 };
    case "definitions":
      return {
        style: "definitions",
        margin: [0, 0, 0, 6],
        table: {
          dontBreakRows: true,
          widths: [190, "*"],
          body: block.items.map(item => [{ text: runsToPdf(item.term), color: color("--text-soft") }, { text: runsToPdf(item.value) }])
        },
        layout: PLAIN_LAYOUT
      };
    case "table":
      return tableNode(block);
    case "figure": {
      const image = images[block.chart];
      const caption = { text: block.caption, style: "caption" };
      return { unbreakable: true, margin: [0, 4, 0, 10], stack: image ? [{ image, width: PDF_LAYOUT.contentWidth }, caption] : [caption] };
    }
  }
}

function sectionNodes(section: Section, images: ReportImages): Node[] {
  return [{ text: `${section.number}. ${section.title}`, style: "h2", headlineLevel: 1 }, ...section.blocks.map(block => blockNode(block, images))];
}

function stamp(doc: ReportDocument): Node {
  const tone = doc.verdict.approved ? "ok" : "bad";
  return {
    width: 170,
    table: {
      widths: ["*"],
      body: [
        [
          {
            fillColor: TONE_FILL[tone],
            stack: [
              { text: doc.verdict.label, bold: true, fontSize: 15, color: TONE_TEXT[tone], characterSpacing: 1 },
              { text: doc.verdict.headline, fontSize: 8, color: TONE_TEXT[tone], margin: [0, 2, 0, 0] }
            ]
          }
        ]
      ]
    },
    layout: { ...PLAIN_LAYOUT, paddingLeft: () => 9, paddingRight: () => 9, paddingTop: () => 7, paddingBottom: () => 7 }
  };
}

function heading(doc: ReportDocument): Node[] {
  return [
    {
      columns: [
        { width: "*", stack: [{ text: doc.title, style: "title" }, { text: doc.design, style: "design" }] },
        stamp(doc)
      ],
      columnGap: 16
    },
    { canvas: [{ type: "line", x1: 0, y1: 0, x2: PDF_LAYOUT.contentWidth, y2: 0, lineWidth: 1.5, lineColor: color("--primary") }], margin: [0, 10, 0, 8] }
  ];
}

function metaTable(doc: ReportDocument): Node {
  return {
    margin: [0, 0, 0, 10],
    table: { widths: [80, "*"], body: doc.meta.map(item => [{ text: item.label, bold: true, color: color("--muted") }, { text: runsToPdf(item.value) }]) },
    layout: PLAIN_LAYOUT
  };
}

function kpiCell(kpi: Kpi): Node {
  return {
    fillColor: TONE_FILL[kpi.tone],
    stack: [
      { text: kpi.label, fontSize: 7.5, bold: true, color: color("--text-soft") },
      { text: kpi.value, fontSize: 12.5, bold: true, color: TONE_TEXT[kpi.tone], margin: [0, 2, 0, 1] },
      { text: kpi.detail, fontSize: 7, color: color("--muted") }
    ]
  };
}

function kpiTable(doc: ReportDocument): Node {
  return { margin: [0, 0, 0, 4], table: { widths: doc.kpis.map(() => "*"), body: [doc.kpis.map(kpiCell)] }, layout: KPI_LAYOUT };
}

/** Pasa un título a la hoja siguiente si no le sigue nada en la suya. */
function pageBreakBefore(node: { headlineLevel?: number }, query: { getFollowingNodesOnPage: () => unknown[] }): boolean {
  return Boolean(node.headlineLevel) && query.getFollowingNodesOnPage().length === 0;
}

export function pdfDefinition(doc: ReportDocument, images: ReportImages, options: { compress?: boolean } = {}) {
  return {
    pageSize: PDF_LAYOUT.pageSize,
    pageMargins: PDF_LAYOUT.margins,
    compress: options.compress ?? true,
    info: { title: `${doc.title} · ${doc.design}`, author: REPORT_AUTHORS, subject: doc.verdict.label, creator: "Coaster-Certifier" },
    header: (page: number) =>
      page === 1
        ? null
        : {
            margin: [PDF_LAYOUT.margins[0], 26, PDF_LAYOUT.margins[2], 0],
            fontSize: 7.5,
            color: color("--muted"),
            columns: [
              { text: doc.design, width: "*" },
              { text: `${doc.title} · ${doc.verdict.label}`, width: "auto", alignment: "right" }
            ]
          },
    footer: (page: number, pages: number) => ({
      margin: [PDF_LAYOUT.margins[0], 22, PDF_LAYOUT.margins[2], 0],
      fontSize: 7.5,
      color: color("--muted"),
      columns: [
        { text: doc.footer, width: "*" },
        { text: `página ${page} de ${pages}`, width: "auto", alignment: "right" }
      ]
    }),
    pageBreakBefore,
    content: [...heading(doc), metaTable(doc), kpiTable(doc), ...doc.sections.flatMap(section => sectionNodes(section, images))],
    defaultStyle: { font: "Roboto", fontSize: 9.5, lineHeight: 1.2, color: color("--text") },
    styles: {
      title: { fontSize: 20, bold: true, color: color("--text") },
      design: { fontSize: 11, color: color("--text-soft"), margin: [0, 3, 0, 0] },
      h2: { fontSize: 13, bold: true, color: color("--primary-strong"), margin: [0, 14, 0, 6] },
      h3: { fontSize: 10.5, bold: true, color: color("--text-soft"), margin: [0, 6, 0, 4] },
      tableHeader: { bold: true, color: color("--text-soft") },
      caption: { fontSize: 8, italics: true, color: color("--text-soft"), margin: [0, 4, 0, 0] },
      dataTable: {},
      definitions: {}
    }
  };
}
