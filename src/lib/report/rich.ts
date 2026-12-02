/**
 * Texto con subíndices y superíndices reales, compartido por la hoja en
 * pantalla, el PDF y la página web.
 *
 * Se escribe con la misma marca que usan los símbolos del anexo: `v_E` o
 * `v_{E}` pone «E» abajo (sin llaves, el subíndice es la palabra que sigue),
 * y `^{2}` o `^2` pone «2» arriba.
 */
export type Run = { text: string; sub?: true; sup?: true; italic?: true };
export type RichText = readonly Run[];

/** Letras y dígitos ASCII: «²» o «₀» ya son tipográficos y no entran. */
const WORD = /^[\p{L}0-9]+/u;

function push(runs: Run[], run: Run): void {
  if (!run.text) return;
  const last = runs.at(-1);
  const sameStyle = last && last.sub === run.sub && last.sup === run.sup && last.italic === run.italic;
  if (sameStyle) runs[runs.length - 1] = { ...last, text: last.text + run.text };
  else runs.push(run);
}

/** Lee la marca que sigue a `_` o `^`: el grupo entre llaves o la palabra. */
function readMark(markup: string, start: number, single: boolean): { text: string; end: number } | null {
  if (markup[start] === "{") {
    const close = markup.indexOf("}", start);
    return close > start ? { text: markup.slice(start + 1, close), end: close + 1 } : null;
  }
  const word = WORD.exec(markup.slice(start));
  if (!word) return null;
  const text = single ? word[0][0] : word[0];
  return { text, end: start + text.length };
}

export function rich(markup: string): RichText {
  const runs: Run[] = [];
  let plainText = "";
  let index = 0;

  while (index < markup.length) {
    const char = markup[index];
    const mark = char === "_" || char === "^" ? readMark(markup, index + 1, char === "^") : null;
    if (!mark) {
      plainText += char;
      index += 1;
      continue;
    }
    push(runs, { text: plainText });
    plainText = "";
    push(runs, char === "_" ? { text: mark.text, sub: true } : { text: mark.text, sup: true });
    index = mark.end;
  }

  push(runs, { text: plainText });
  return runs;
}

/** Símbolo de una magnitud: la base en cursiva y el subíndice derecho. */
export function symbol(markup: string): RichText {
  return rich(markup).map(run => (run.sub || run.sup ? run : { ...run, italic: true }));
}

/** Texto sin formato, sin marcas (para títulos, búsquedas y pruebas). */
export function plain(text: RichText): string {
  return text.map(run => run.text).join("");
}

/** Texto sin marcas, tal cual (nombres de diseño, que pueden traer `_`). */
export function literal(text: string): RichText {
  return text ? [{ text }] : [];
}
