import { describe, test, expect } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { resolve, relative } from "node:path";

const ROOT = resolve(import.meta.dirname, "..");
const walk = dir => readdirSync(dir).flatMap(name => {
  const path = resolve(dir, name);
  return statSync(path).isDirectory() ? walk(path) : [path];
});
/** Componentes de la interfaz (la librería de física no tiene .svelte). */
const COMPONENTS = walk(resolve(ROOT, "src")).filter(path => path.endsWith(".svelte")).map(path => ({ path: relative(ROOT, path), text: readFileSync(path, "utf8") }));

/** Arte con colores propios: avatares, miniaturas a escala, paleta de piel y pelo, y los tokens. */
const ART_ALLOWED = new Set([
  "src/styles/tokens.css",
  "src/components/Avatar.svelte",
  "src/components/TrackThumbnail.svelte",
  "src/components/ColorPicker.svelte"
]);

/** Archivos de la interfaz que contienen el patrón. */
function offenders(pattern) {
  return COMPONENTS.filter(file => pattern.test(file.text)).map(file => file.path);
}

describe("Arquitectura de la interfaz: un solo componente por tipo de control", () => {
  test("ningún componente usa ScrubField ni <input type=number>", () => {
    expect(offenders(/ScrubField/)).toEqual([]);
    expect(offenders(/type="number"/)).toEqual([]);
  });

  test("no hay <select> nativos: la lista desplegable es el componente Select", () => {
    expect(offenders(/<select\b/)).toEqual([]);
  });

  test("la franja ya no tiene una leyenda horizontal", () => {
    expect(COMPONENTS.some(file => file.path.endsWith("LoadLegend.svelte"))).toBe(false);
    expect(offenders(/LoadLegend/)).toEqual([]);
  });

  test("las capas son interruptores del componente Switch", () => {
    expect(offenders(/role="switch"/)).toEqual(["src/components/ui/Switch.svelte"]);
  });

  test("solo las piezas comunes usan la API popover", () => {
    const allowed = ["src/components/ui/Popover.svelte"];
    expect(offenders(/\bpopover="/).filter(path => !allowed.includes(path))).toEqual([]);
  });

  test("las listas desplegables y los menús usan la misma fila (.list-row)", () => {
    const lists = COMPONENTS.filter(file => /ui\/(Select|ActionMenu)\.svelte$/.test(file.path));
    expect(lists).toHaveLength(2);
    for (const file of lists) expect(file.text, file.path).toContain('class="list-row"');
    expect(offenders(/^\s*\.(option|item)\s*\{/m)).toEqual([]);
  });

  test("el ícono de un Button va en su prop icon", () => {
    const iconAsChild = /<Button\b(?:=>|[^>])*>\s*<[A-Z]/;
    expect(offenders(iconAsChild)).toEqual([]);
  });

  test("lo que se prende y se apaga no define su propio presionado", () => {
    const ownPressed = /(button\.active|\.trigger\.open|\.icon-button\[aria-pressed="true"\]|\.trigger\.round\[aria-expanded="true"\]|\.chip\.on)\s*[{,]/;
    expect(offenders(ownPressed)).toEqual([]);
  });

  test("no hay glifos de texto donde corresponde un ícono", () => {
    expect(offenders(/[✔✘⚠⤓🖨✕]/u)).toEqual([]);
  });

  test("no hay colores hexadecimales fuera de los tokens y del arte permitido", () => {
    const stylesheets = walk(resolve(ROOT, "src")).filter(path => path.endsWith(".css")).map(path => ({ path: relative(ROOT, path), text: readFileSync(path, "utf8") }));
    const files = [...COMPONENTS, ...stylesheets].filter(file => !ART_ALLOWED.has(file.path));
    const hex = /#[0-9a-fA-F]{3,8}\b/;

    expect(files.filter(file => hex.test(file.text.replace(/\{#[a-z]+/g, ""))).map(file => file.path)).toEqual([]);
  });
});

describe("Capas: la lógica de lib/ no depende de los componentes (pendiente 269)", () => {
  test("ningún archivo de src/lib importa de src/components", () => {
    const lib = walk(resolve(ROOT, "src/lib")).map(path => ({ path: relative(ROOT, path), text: readFileSync(path, "utf8") }));

    expect(lib.filter(file => /from\s+["'][./]*\/?components\//.test(file.text)).map(file => file.path)).toEqual([]);
  });
});

describe("Superficies flotantes con sus tokens (pendiente 114)", () => {
  test("los fondos de las superficies flotantes y los globos usan --overlay-surface y --tooltip-bg, no el valor repetido", () => {
    expect(offenders(/background:\s*rgb\(255 255 255 \/ 9\d%\)/)).toEqual([]);
    expect(offenders(/background:\s*rgb\(45 33 64 \/ 92%\)/)).toEqual([]);
  });
});

describe("Un solo indicador de carga (retoques: el indicador quieto)", () => {
  test("solo Spinner.svelte usa LoaderCircle y define la animación de giro", () => {
    const others = COMPONENTS.filter(file => file.path !== "src/components/ui/Spinner.svelte");

    expect(others.filter(file => /LoaderCircle/.test(file.text)).map(file => file.path)).toEqual([]);
    expect(others.filter(file => /@keyframes\s+spin\b/.test(file.text)).map(file => file.path)).toEqual([]);
  });
});

describe("Texto solo para lectores de pantalla (revisión final)", () => {
  test("ningún componente define .visually-hidden: es una clase global de shared.css", () => {
    const shared = readFileSync(resolve(ROOT, "src/styles/shared.css"), "utf8");

    expect(shared).toMatch(/\.visually-hidden\s*\{/);
    expect(COMPONENTS.filter(file => /\.visually-hidden\s*\{/.test(file.text)).map(file => file.path)).toEqual([]);
  });
});
