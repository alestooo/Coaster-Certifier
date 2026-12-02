<script lang="ts">
  import type { Block, Cell, Column, ReportDocument, ReportImages } from "../../lib/report/types";
  import RichText from "../ui/RichText.svelte";

  /**
   * El informe en pantalla: la misma hoja que el PDF y la página web (ficha,
   * indicadores, secciones numeradas y figuras), leída del mismo modelo.
   * En el teléfono las tablas anchas se desplazan dentro de su caja.
   */
  let {
    doc,
    images,
    imagesFailed = false
  }: {
    doc: ReportDocument;
    images: ReportImages;
    /** Las figuras no se pudieron dibujar (p. ej., sin red para Chart.js). */
    imagesFailed?: boolean;
  } = $props();

  type TableBlock = Extract<Block, { kind: "table" }>;

  /** Cada celda con la columna donde empieza (las que ocupan varias corren el índice). */
  function placed(table: TableBlock, cells: Cell[]): { cell: Cell; column: Column | undefined }[] {
    let index = 0;
    return cells.map(cell => {
      const column = table.columns[index];
      index += cell.span ?? 1;
      return { cell, column };
    });
  }
</script>

<article class="sheet" aria-label={`${doc.title} · ${doc.design}`}>
  <header class="head">
    <div>
      <p class="title">{doc.title}</p>
      <p class="design">{doc.design}</p>
    </div>
    <div class="stamp" class:ok={doc.verdict.approved} class:bad={!doc.verdict.approved}>
      <strong>{doc.verdict.label}</strong>
      <span>{doc.verdict.headline}</span>
    </div>
  </header>

  <dl class="meta">
    {#each doc.meta as item (item.label)}
      <dt>{item.label}</dt>
      <dd><RichText text={item.value} /></dd>
    {/each}
  </dl>

  <ul class="kpis">
    {#each doc.kpis as kpi (kpi.label)}
      <li class={kpi.tone}>
        <span>{kpi.label}</span>
        <strong>{kpi.value}</strong>
        <small>{kpi.detail}</small>
      </li>
    {/each}
  </ul>

  {#each doc.sections as section (section.id)}
    <section id={`informe-${section.id}`}>
      <h3>{section.number}. {section.title}</h3>
      {#each section.blocks as block, index (index)}
        {#if block.kind === "paragraph"}
          <p><RichText text={block.text} /></p>
        {:else if block.kind === "list"}
          <ul class="list">
            {#each block.items as item, itemIndex (itemIndex)}<li><RichText text={item} /></li>{/each}
          </ul>
        {:else if block.kind === "subheading"}
          <h4>{block.text}</h4>
        {:else if block.kind === "definitions"}
          <dl class="defs">
            {#each block.items as item, itemIndex (itemIndex)}
              <dt><RichText text={item.term} /></dt>
              <dd><RichText text={item.value} /></dd>
            {/each}
          </dl>
        {:else if block.kind === "table"}
          <div class="table-scroll">
            <table>
              <thead>
                <tr>
                  {#each block.columns as column, columnIndex (columnIndex)}
                    <th class:num={column.align === "right"}><RichText text={column.label} /></th>
                  {/each}
                </tr>
              </thead>
              <tbody>
                {#each block.rows as cells, rowIndex (rowIndex)}
                  <tr>
                    {#each placed(block, cells) as { cell, column }, cellIndex (cellIndex)}
                      <td class={cell.tone} class:num={column?.align === "right" && !cell.span} colspan={cell.span ?? 1}>
                        <RichText text={cell.text} />
                      </td>
                    {/each}
                  </tr>
                {/each}
              </tbody>
            </table>
          </div>
        {:else if block.kind === "figure"}
          <figure>
            {#if images[block.chart]}
              <img src={images[block.chart]} alt={block.caption} width="1600" height="900" />
            {:else}
              <div class="figure-wait" role="status">
                {imagesFailed ? "No se pudo dibujar la gráfica." : "Dibujando la gráfica…"}
              </div>
            {/if}
            <figcaption>{block.caption}</figcaption>
          </figure>
        {/if}
      {/each}
    </section>
  {/each}

  <footer class="foot">{doc.footer}</footer>
</article>

<style>
  .sheet {
    max-width: 794px;
    margin: 0 auto;
    padding: 48px 56px;
    background: var(--surface);
    box-shadow: var(--shadow);
    color: var(--text);
    font-size: var(--text-13);
    line-height: 1.5;
  }

  .head {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    gap: var(--space-4);
    padding-bottom: var(--space-3);
    border-bottom: 2px solid var(--primary);
  }

  .title {
    margin: 0;
    font-size: 24px;
    font-weight: var(--weight-black);
  }

  .design {
    margin: 2px 0 0;
    font-size: 15px;
    color: var(--text-soft);
  }

  .stamp {
    display: grid;
    gap: 2px;
    min-width: 180px;
    max-width: 240px;
    padding: 10px 14px;
    border-radius: var(--radius-sm);
  }

  .stamp strong {
    font-size: 18px;
    font-weight: var(--weight-black);
    letter-spacing: 1.5px;
  }

  .stamp span {
    font-size: var(--text-12);
    line-height: 1.35;
  }

  .stamp.ok {
    background: var(--success-soft);
    color: var(--success-text);
  }

  .stamp.bad {
    background: var(--danger-soft);
    color: var(--danger-text);
  }

  .meta {
    display: grid;
    grid-template-columns: max-content 1fr;
    gap: 4px var(--space-4);
    margin: var(--space-4) 0;
  }

  .meta dt {
    font-weight: var(--weight-bold);
    color: var(--muted);
  }

  .meta dd,
  .defs dd {
    margin: 0;
  }

  .kpis {
    display: grid;
    grid-template-columns: repeat(5, minmax(0, 1fr));
    gap: var(--space-2);
    margin: 0 0 var(--space-2);
    padding: 0;
    list-style: none;
  }

  .kpis li {
    display: flex;
    flex-direction: column;
    gap: 2px;
    padding: 10px;
    border-radius: var(--radius-sm);
    background: var(--surface-muted);
  }

  .kpis span {
    font-size: var(--text-11);
    font-weight: var(--weight-bold);
    color: var(--text-soft);
  }

  .kpis strong {
    font-size: 17px;
    font-weight: var(--weight-black);
  }

  .kpis small {
    font-size: var(--text-11);
    color: var(--muted);
  }

  .kpis .ok {
    background: var(--success-soft);
  }

  .kpis .ok strong {
    color: var(--success-text);
  }

  .kpis .warn {
    background: var(--warn-soft);
  }

  .kpis .warn strong {
    color: var(--warn-text);
  }

  .kpis .bad {
    background: var(--danger-soft);
  }

  .kpis .bad strong {
    color: var(--danger-text);
  }

  h3 {
    margin: var(--space-6) 0 var(--space-2);
    font-size: 17px;
    font-weight: var(--weight-black);
    color: var(--primary-strong);
  }

  h4 {
    margin: var(--space-3) 0 var(--space-1);
    font-size: 14px;
    color: var(--text-soft);
  }

  p {
    margin: 0 0 var(--space-2);
  }

  .list {
    margin: 0 0 var(--space-2);
    padding-left: 20px;
  }

  .defs {
    display: grid;
    grid-template-columns: minmax(180px, max-content) 1fr;
    gap: 3px var(--space-4);
    margin: 0 0 var(--space-2);
  }

  .defs dt {
    color: var(--text-soft);
  }

  /* En el teléfono la tabla se desplaza dentro de su caja; la página no se desborda. */
  .table-scroll {
    margin: 2px 0 var(--space-3);
    overflow-x: auto;
    -webkit-overflow-scrolling: touch;
  }

  table {
    width: 100%;
    border-collapse: collapse;
    font-size: var(--text-12);
  }

  th,
  td {
    padding: 4px 8px 4px 0;
    text-align: left;
    vertical-align: top;
  }

  thead th {
    border-top: 1px solid var(--text-soft);
    border-bottom: 1px solid var(--text-soft);
    color: var(--text-soft);
  }

  tbody td {
    border-bottom: 1px solid var(--border);
  }

  .num {
    text-align: right;
    white-space: nowrap;
    font-variant-numeric: tabular-nums;
  }

  td.ok {
    font-weight: var(--weight-bold);
    color: var(--success-text);
  }

  td.warn {
    font-weight: var(--weight-bold);
    color: var(--warn-text);
  }

  td.bad {
    font-weight: var(--weight-bold);
    color: var(--danger-text);
  }

  td.muted {
    font-style: italic;
    color: var(--muted);
  }

  figure {
    margin: var(--space-2) 0 var(--space-4);
  }

  figure img {
    display: block;
    width: 100%;
    height: auto;
  }

  .figure-wait {
    display: grid;
    place-items: center;
    aspect-ratio: 16 / 9;
    border: 1px dashed var(--border-strong);
    border-radius: var(--radius-sm);
    background: var(--surface-soft);
    color: var(--muted);
  }

  figcaption {
    margin-top: var(--space-1);
    font-size: var(--text-12);
    font-style: italic;
    color: var(--text-soft);
  }

  .foot {
    margin-top: var(--space-6);
    padding-top: var(--space-2);
    border-top: 1px solid var(--border);
    font-size: var(--text-11);
    color: var(--muted);
  }

  @media (max-width: 700px) {
    .sheet {
      padding: var(--space-4);
    }

    .head {
      flex-direction: column;
    }

    .stamp {
      max-width: none;
    }

    .kpis {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }

    .defs {
      grid-template-columns: 1fr;
      gap: 0;
    }

    .defs dd {
      margin-bottom: var(--space-2);
    }

    /* Las tablas anchas conservan su ancho y se desplazan en su caja. */
    table {
      min-width: 36rem;
    }
  }

  /* Impresa desde el menú del navegador: figuras, filas e indicadores enteros; los títulos no quedan solos al pie. */
  @media print {
    figure,
    tr,
    .kpis li {
      break-inside: avoid;
    }

    h3,
    h4 {
      break-after: avoid;
    }

    .table-scroll {
      overflow: visible;
    }
  }
</style>
