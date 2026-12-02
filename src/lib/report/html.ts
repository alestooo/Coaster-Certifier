/**
 * El informe como página web autónoma: un solo archivo con su estilo y sus
 * figuras incrustadas, que se abre sin el taller y se imprime en A4 con la
 * misma jerarquía que el PDF. «Imprimir…» imprime este documento.
 */
import type { Block, Cell, Column, Kpi, ReportDocument, ReportImages, Section } from "./types";
import type { RichText } from "./rich";
import { REPORT_COLORS } from "./palette";

const ESCAPES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };

export function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, character => ESCAPES[character]);
}

/** Texto con formato: subíndices, superíndices y cursivas reales. */
function richHtml(text: RichText): string {
  return text
    .map(run => {
      let html = escapeHtml(run.text);
      if (run.italic) html = `<i>${html}</i>`;
      if (run.sub) html = `<sub>${html}</sub>`;
      if (run.sup) html = `<sup>${html}</sup>`;
      return html;
    })
    .join("");
}

const toneClass = (tone: string | undefined) => (tone ? ` class="${tone}"` : "");

function cellHtml(cell: Cell, column: Column | undefined): string {
  const classes = [column?.align === "right" && !cell.span ? "num" : "", cell.tone ?? ""].filter(Boolean).join(" ");
  const span = cell.span && cell.span > 1 ? ` colspan="${cell.span}"` : "";
  return `<td${classes ? ` class="${classes}"` : ""}${span}>${richHtml(cell.text)}</td>`;
}

function tableHtml(block: Extract<Block, { kind: "table" }>): string {
  const head = block.columns.map(column => `<th${column.align === "right" ? ' class="num"' : ""}>${richHtml(column.label)}</th>`).join("");
  const rows = block.rows
    .map(cells => {
      let index = 0;
      const html = cells.map(cell => {
        const column = block.columns[index];
        index += cell.span ?? 1;
        return cellHtml(cell, column);
      });
      return `<tr>${html.join("")}</tr>`;
    })
    .join("\n");
  return `<div class="table-scroll"><table><thead><tr>${head}</tr></thead><tbody>\n${rows}\n</tbody></table></div>`;
}

function blockHtml(block: Block, images: ReportImages): string {
  switch (block.kind) {
    case "paragraph":
      return `<p>${richHtml(block.text)}</p>`;
    case "list":
      return `<ul>${block.items.map(item => `<li>${richHtml(item)}</li>`).join("")}</ul>`;
    case "subheading":
      return `<h3>${escapeHtml(block.text)}</h3>`;
    case "definitions":
      return `<dl class="defs">${block.items.map(item => `<div><dt>${richHtml(item.term)}</dt><dd>${richHtml(item.value)}</dd></div>`).join("")}</dl>`;
    case "table":
      return tableHtml(block);
    case "figure": {
      const image = images[block.chart];
      const picture = image ? `<img src="${escapeHtml(image)}" alt="${escapeHtml(block.caption)}" width="1600" height="900">` : "";
      return `<figure>${picture}<figcaption>${escapeHtml(block.caption)}</figcaption></figure>`;
    }
  }
}

function sectionHtml(section: Section, images: ReportImages): string {
  return `<section id="${section.id}">\n<h2>${section.number}. ${escapeHtml(section.title)}</h2>\n${section.blocks.map(block => blockHtml(block, images)).join("\n")}\n</section>`;
}

function kpiHtml(kpi: Kpi): string {
  return `<li${toneClass(kpi.tone)}><span>${escapeHtml(kpi.label)}</span><strong>${escapeHtml(kpi.value)}</strong><small>${escapeHtml(kpi.detail)}</small></li>`;
}

const c = REPORT_COLORS;

const STYLE = `
@page { size: A4; margin: 18mm; }
* { box-sizing: border-box; }
html { background: ${c["--surface-muted"]}; }
body { margin: 0; padding: 24px 12px; color: ${c["--text"]}; font: 10pt/1.45 "Nunito", "Segoe UI", system-ui, sans-serif; }
.sheet { max-width: 210mm; margin: 0 auto; padding: 18mm; background: #ffffff; box-shadow: 0 2px 12px rgba(45, 33, 64, 0.12); }
.head { display: flex; justify-content: space-between; align-items: flex-start; gap: 16px; padding-bottom: 10px; border-bottom: 2px solid ${c["--primary"]}; }
h1 { margin: 0; font-size: 20pt; }
.design { margin: 4px 0 0; color: ${c["--text-soft"]}; font-size: 11pt; }
.stamp { min-width: 170px; padding: 8px 12px; border-radius: 6px; }
.stamp strong { display: block; font-size: 15pt; letter-spacing: 1px; }
.stamp span { font-size: 8.5pt; }
.stamp.ok { background: ${c["--success-soft"]}; color: ${c["--success-text"]}; }
.stamp.bad { background: ${c["--danger-soft"]}; color: ${c["--danger-text"]}; }
.meta { display: grid; grid-template-columns: max-content 1fr; gap: 3px 16px; margin: 12px 0; }
.meta dt { color: ${c["--muted"]}; font-weight: 700; }
.meta dd { margin: 0; }
.kpis { display: grid; grid-template-columns: repeat(5, 1fr); gap: 6px; margin: 0 0 8px; padding: 0; list-style: none; }
.kpis li { display: flex; flex-direction: column; gap: 2px; padding: 8px; border-radius: 6px; background: ${c["--surface-muted"]}; }
.kpis span { color: ${c["--text-soft"]}; font-size: 8pt; font-weight: 700; }
.kpis strong { font-size: 13pt; }
.kpis small { color: ${c["--muted"]}; font-size: 7.5pt; }
.kpis .ok { background: ${c["--success-soft"]}; } .kpis .ok strong { color: ${c["--success-text"]}; }
.kpis .warn { background: ${c["--warn-soft"]}; } .kpis .warn strong { color: ${c["--warn-text"]}; }
.kpis .bad { background: ${c["--danger-soft"]}; } .kpis .bad strong { color: ${c["--danger-text"]}; }
h2 { margin: 18px 0 6px; color: ${c["--primary-strong"]}; font-size: 13pt; break-after: avoid; }
h3 { margin: 10px 0 4px; color: ${c["--text-soft"]}; font-size: 10.5pt; break-after: avoid; }
ul { margin: 0 0 6px; padding-left: 18px; }
p { margin: 0 0 6px; }
.defs { display: grid; grid-template-columns: minmax(180px, max-content) 1fr; gap: 2px 16px; margin: 0 0 8px; }
.defs div { display: contents; }
.defs dt { color: ${c["--text-soft"]}; }
.defs dd { margin: 0; }
.table-scroll { overflow-x: auto; margin: 2px 0 10px; }
table { width: 100%; border-collapse: collapse; font-size: 8.5pt; }
th, td { padding: 3px 6px 3px 0; text-align: left; vertical-align: top; }
thead { display: table-header-group; }
thead th { color: ${c["--text-soft"]}; border-top: 1px solid ${c["--text-soft"]}; border-bottom: 1px solid ${c["--text-soft"]}; }
tbody td { border-bottom: 0.5px solid ${c["--border"]}; }
.num { text-align: right; white-space: nowrap; }
td.ok { color: ${c["--success-text"]}; font-weight: 700; }
td.warn { color: ${c["--warn-text"]}; font-weight: 700; }
td.bad { color: ${c["--danger-text"]}; font-weight: 700; }
td.muted { color: ${c["--muted"]}; font-style: italic; }
figure { margin: 6px 0 12px; }
figure img { display: block; width: 100%; height: auto; }
figcaption { margin-top: 4px; color: ${c["--text-soft"]}; font-size: 8.5pt; font-style: italic; }
tr, figure, .kpis li { break-inside: avoid; }
.foot { margin-top: 18px; padding-top: 6px; border-top: 1px solid ${c["--border"]}; color: ${c["--muted"]}; font-size: 8pt; }
@media print {
  html, body { background: #ffffff; padding: 0; }
  .sheet { max-width: none; padding: 0; box-shadow: none; }
  .table-scroll { overflow: visible; }
}
@media (max-width: 700px) {
  .sheet { padding: 16px; }
  .head { flex-direction: column; }
  .kpis { grid-template-columns: repeat(2, 1fr); }
}
`;

export function reportHtml(doc: ReportDocument, images: ReportImages): string {
  const tone = doc.verdict.approved ? "ok" : "bad";
  const meta = doc.meta.map(item => `<dt>${escapeHtml(item.label)}</dt><dd>${richHtml(item.value)}</dd>`).join("");
  return `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(`${doc.title} · ${doc.design}`)}</title>
<style>${STYLE}</style>
</head>
<body>
<main class="sheet">
<header class="head">
<div><h1>${escapeHtml(doc.title)}</h1><p class="design">${escapeHtml(doc.design)}</p></div>
<div class="stamp ${tone}"><strong>${doc.verdict.label}</strong><span>${escapeHtml(doc.verdict.headline)}</span></div>
</header>
<dl class="meta">${meta}</dl>
<ul class="kpis">${doc.kpis.map(kpiHtml).join("")}</ul>
${doc.sections.map(section => sectionHtml(section, images)).join("\n")}
<footer class="foot">${escapeHtml(doc.footer)}</footer>
</main>
</body>
</html>
`;
}
