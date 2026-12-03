import { test, expect, type Page, type Locator, type Download } from "@playwright/test";
import { unzipSync } from "fflate";

/** Entra al taller desde el menú y espera el primer dictamen. */
/** Escribe la cantidad de pasajeros en el panel «Tren y pasajeros». */
async function setPassengerCount(panel: Locator, count: number) {
  const field = panel.getByRole("textbox", { name: "Cantidad de pasajeros" });
  await field.fill(String(count));
  await field.press("Enter");
}

async function openWorkshop(page: Page) {
  await page.goto("/");
  await page.getByRole("button", { name: /Diseñar y certificar/ }).click();
  await expect(verdict(page)).toContainText(/Aprobado|Rechazado/, { timeout: 15_000 });
}

const verdict = (page: Page) => page.locator(".bar .verdict");
/** Lo que el encuadre deja libre arriba del lienzo, sin pista (`MARGIN_TOP` de la cámara, px). */
const TRACK_TOP_MARGIN_PX = 54;
/** Margen de los controles sobre el lienzo (`top-right`, `bottom-right`…): los avisos se alinean con «Vista». */
const CANVAS_INSET_PX = 12;
/** Avisos compactos del escritorio (retoques): ancho máximo y alto de uno con título, detalle y acción. */
const NOTICE_MAX_WIDTH_PX = 340;
const NOTICE_WITH_ACTION_MAX_HEIGHT_PX = 88;
/** El medidor de fuerza g se dibuja debajo de «Vista», de 64 a 164 px del borde de arriba del lienzo (`gaugePanel`). */
const GAUGE_BOTTOM_PX = 164;
/** Lienzo mínimo del teléfono para la columna de controles bajo «Vista» (`COLUMN_MIN_STAGE_PX`). */
const COLUMN_MIN_STAGE_PX = 331;
const handle = (page: Page, name: RegExp) => page.getByRole("slider", { name });
const brakeEnd = (page: Page) => handle(page, /Fin de la zona de frenado/);
const brakeEntry = (page: Page) => handle(page, /Inicio de la zona de frenado/);

/** La caja de un aviso ya quieto: su entrada (deslizarse) terminó. */
async function settledBox(locator: Locator) {
  await locator.evaluate(element => Promise.all(element.getAnimations().map(animation => animation.finished)));
  return locator.boundingBox();
}

/** Elige una descarga del menú «Descargar» del informe abierto. */
async function downloadFromReport(page: Page, report: Locator, item: string) {
  await report.getByRole("button", { name: "Descargar", exact: true }).click();
  await page.getByRole("menuitem", { name: item }).click();
}

async function center(locator: Locator) {
  const box = await locator.boundingBox();
  if (!box) throw new Error("Elemento sin caja");
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

/** Arrastra la manija F hasta quedar a `gap` px de E. */
async function dragBrakeEndTowardsEntry(page: Page, gap = 14) {
  const from = await center(brakeEnd(page));
  const to = await center(brakeEntry(page));
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(to.x + gap, from.y, { steps: 12 });
  await page.mouse.up();
}

/** Clic sobre la vía, a mitad de la zona de frenado. */
async function selectBraking(page: Page) {
  const e = await center(brakeEntry(page));
  const f = await center(brakeEnd(page));
  await page.mouse.click((e.x + f.x) / 2, e.y);
  await expect(page.getByRole("complementary", { name: "Frenado" })).toBeVisible();
}

/** Bytes de un archivo descargado. */
async function readDownload(download: Download): Promise<Buffer> {
  const stream = await download.createReadStream();
  const chunks: Buffer[] = [];
  for await (const chunk of stream) chunks.push(Buffer.from(chunk));
  return Buffer.concat(chunks);
}

/** Páginas de un PDF: cuenta los objetos /Type /Page (no /Pages). */
function pdfPages(bytes: Buffer): number {
  return (bytes.toString("latin1").match(/\/Type\s*\/Page[^s]/g) ?? []).length;
}

/** Ancho y alto de un PNG, leídos del encabezado IHDR (bytes 16–23). */
function pngSize(bytes: Buffer) {
  expect(bytes.subarray(1, 4).toString("latin1")).toBe("PNG");
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
}

/** Segundos del cabezal leídos del texto de la píldora («t = 12,3 / 24,6 s»). */
function playbackSeconds(text: string | null): number {
  const match = /^t = ([\d,]+) \//.exec(text?.trim() ?? "");
  return match ? Number(match[1].replace(",", ".")) : Number.NaN;
}

async function chooseInPicker(page: Page, name: RegExp) {
  await page.getByRole("button", { name: /Trazado del anexo|Loop|Bajada simple|Valle|Plano|Personalizado/ }).first().click();
  await page.getByRole("dialog", { name: "Trazados y escenarios" }).getByRole("button", { name }).click();
}

type Rect = { x: number; y: number; width: number; height: number };

/** Dos cajas se tapan (compartir un borde no cuenta). */
function boxesCross(a: Rect | null, b: Rect | null): boolean {
  if (!a || !b) throw new Error("caja sin medir");
  return a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;
}

/** Recorre con Tab hasta que el foco (del teclado) llega al elemento. */
async function tabTo(page: Page, target: Locator) {
  for (let presses = 0; presses < 80; presses++) {
    await page.keyboard.press("Tab");
    if (await target.evaluate(element => element === document.activeElement)) return;
  }
  throw new Error("Tab no llegó al elemento");
}

/** Abre «Vista» (arriba a la derecha del lienzo) y devuelve su panel. */
async function openView(page: Page) {
  await page.getByRole("button", { name: "Vista", exact: true }).click();
  const panel = page.getByRole("dialog", { name: "Vista" });
  await expect(panel).toBeVisible();
  return panel;
}

/** Abre el menú (?) del lienzo y elige una opción. */
async function openHelp(page: Page, item: string) {
  await page.getByRole("button", { name: "Ayuda", exact: true }).click();
  await page.getByRole("menu", { name: "Ayuda" }).getByRole("menuitem", { name: item }).click();
}

/** El panel lateral de un problema («Problema: Fuerza g demasiado alta»). */
const issuePanel = (page: Page) => page.getByRole("complementary", { name: /^Problema:/ });

/** Las tarjetas de «Correcciones verificadas» del panel del problema. */
const fixCards = (page: Page) => issuePanel(page).getByRole("list", { name: "Correcciones verificadas" }).getByRole("button");

/** Abre el pin del «Loop circular» y aplica su primera corrección verificada. */
async function applyFirstCorrection(page: Page) {
  await page.getByRole("button", { name: /^Problema: Fuerza g demasiado alta/ }).click();
  const card = fixCards(page).first();
  await expect(card).toBeVisible({ timeout: 30_000 });
  await card.click();
}

/** El botón que abre y cierra el panel de gráficas. */
const chartsToggle = (page: Page) => page.getByRole("button", { name: "Gráficas", exact: true });
/** Las tarjetas del panel de gráficas, en orden. */
const chartCards = (page: Page) => page.locator(".telemetry [data-chart]");
const chartCard = (page: Page, name: string) => page.locator(".telemetry").getByRole("group", { name, exact: true });

/** Alto del cuerpo del panel de gráficas (px). */
async function chartsHeight(page: Page) {
  return (await page.locator("#telemetry-body").boundingBox())?.height ?? 0;
}

async function openCharts(page: Page) {
  if ((await chartsToggle(page).getAttribute("aria-expanded")) !== "true") await chartsToggle(page).click();
  await expect(chartCards(page)).toHaveCount(8);
}

/** Elige una magnitud en un eje de la gráfica personalizada. */
async function chooseAxis(page: Page, axis: "Eje Y" | "Eje X", name: string) {
  await page.getByRole("button", { name: new RegExp(`^${axis}:`) }).click();
  await page.getByRole("listbox", { name: axis }).getByRole("option", { name: new RegExp(`^${name}`) }).click();
  await expect(page.getByRole("button", { name: `${axis}: ${name}` })).toBeVisible();
}

/** Posiciones (redondeadas) de las tarjetas del panel. */
const cardOrigins = (page: Page) =>
  chartCards(page).evaluateAll(cards => cards.map(card => {
    const box = card.getBoundingClientRect();
    return { x: Math.round(box.x), y: Math.round(box.y) };
  }));

const notice = (page: Page, text: string) => page.getByRole("region", { name: "Avisos" }).getByRole("status").filter({ hasText: text });

test.describe("Taller de diseño", () => {
  test("el taller abre directo con el anexo, se reproduce y aprueba", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", error => errors.push(error.message));

    await openWorkshop(page);
    await expect(verdict(page)).toContainText("Aprobado");
    await expect(page.getByRole("button", { name: /Trazado del anexo/ })).toBeVisible();

    // La reproducción avanza el tiempo y luego se completa al instante.
    const time = page.locator(".pill .time");
    await page.getByRole("button", { name: "Reproducir" }).click();
    await expect(time).not.toHaveText(/^t = 0,0 \//, { timeout: 5_000 });
    await page.getByRole("button", { name: "Pausar" }).click();
    await page.getByRole("button", { name: "Saltar al final" }).click();

    await verdict(page).click();
    const panel = page.getByRole("complementary", { name: "Dictamen" });
    await expect(panel.locator(".badge", { hasText: "APROBADO" })).toBeVisible();
    await panel.getByRole("button", { name: "Ver informe de certificación" }).click();
    await expect(page.getByRole("dialog", { name: /Informe de certificación/ })).toBeVisible();

    expect(errors).toEqual([]);
  });

  test("arrastrar F a la izquierda rechaza por frenado y un Ctrl+Z lo recupera", async ({ page }) => {
    await openWorkshop(page);
    // Soltar un arrastre no abre el panel (retoques): F se elige con un clic y después se arrastra.
    await brakeEnd(page).click();

    await dragBrakeEndTowardsEntry(page);

    await expect(verdict(page)).toContainText(/Rechazado: no se detiene a tiempo/);
    // Una distancia medida: un decimal (los metros disponibles son d_f, sin decimales).
    await expect(page.getByRole("complementary", { name: "Frenado" })).toContainText(/necesita \d+,\d m/);

    await page.keyboard.press("Control+z");
    await expect(verdict(page)).toContainText("Aprobado");
    await expect(brakeEnd(page)).toHaveAttribute("aria-valuenow", "60");
  });

  test("con el panel abierto, arrastrar F sigue sobre la vía y rechaza", async ({ page }) => {
    await openWorkshop(page);
    await page.getByRole("button", { name: /Reglas/ }).click();
    await expect(page.getByRole("complementary", { name: "Reglas y precisión" })).toBeVisible();

    const stage = await page.locator(".stage").boundingBox();
    const f = await center(brakeEnd(page));
    expect(stage && f.x < stage.x + stage.width).toBe(true);

    await dragBrakeEndTowardsEntry(page);
    await expect(verdict(page)).toContainText(/Rechazado/);
  });

  test("las flechas sobre la cima del loop suben h_L de a 0,5 m", async ({ page }) => {
    await openWorkshop(page);
    const top = handle(page, /Cima del loop/);

    await top.focus();
    for (let index = 0; index < 4; index++) await page.keyboard.press("ArrowUp");

    await expect(top).toHaveAttribute("aria-valuenow", "23.5");
    await expect(top).toHaveAttribute("aria-valuetext", "Altura del loop: 23,5 m");
  });

  test("un valor escrito fuera de rango muestra el error y mantiene el último diseño válido", async ({ page }) => {
    await openWorkshop(page);
    await selectBraking(page);

    const length = page.locator("#field-brakingLength");
    await length.fill("500");
    await length.press("Enter");

    await expect(page.getByRole("complementary", { name: "Frenado" }).getByRole("alert")).toHaveText(
      /Largo de frenado: debe estar entre 1 y 150 m/
    );
    await expect(verdict(page)).toContainText(/valor inválido/i);
    await expect(brakeEnd(page)).toHaveAttribute("aria-valuenow", "60");
  });

  test("pointercancel a mitad del arrastre deja un diseño válido", async ({ page }) => {
    await openWorkshop(page);
    const f = brakeEnd(page);
    const from = await center(f);

    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(from.x - 40, from.y, { steps: 4 });
    await f.dispatchEvent("pointercancel", { pointerId: 1, bubbles: true });
    await page.mouse.up();

    await expect(f).not.toHaveClass(/active/);
    await expect(verdict(page)).toContainText(/Aprobado|Rechazado/);
    await expect(verdict(page)).not.toContainText(/inválido/i);
    const value = Number(await f.getAttribute("aria-valuenow"));
    expect(value).toBeGreaterThanOrEqual(1);
    expect(value).toBeLessThan(80);
  });

  test("rehacer hasta un recorrido sin la colina elegida suelta la selección", async ({ page }) => {
    await openWorkshop(page);
    await chooseInPicker(page, /^Bajada simple ¿/);
    await page.keyboard.press("Control+z");
    const crest = page.getByRole("button", { name: /^Cresta de la colina/ });
    await expect(crest).toBeVisible();

    // Clic en la vía junto a D (no sobre su manija): elige la colina.
    const at = await center(crest);
    await page.mouse.click(at.x + 30, at.y + 1);
    await expect(page.getByRole("complementary", { name: "Colina" })).toBeVisible();

    // Rehacer «Bajada simple»: la colina ya no existe; ni su panel ni su barra quedan abiertos.
    await page.keyboard.press("Control+Shift+z");
    await expect(page.getByRole("complementary", { name: "Colina" })).toHaveCount(0);
    await expect(page.getByRole("toolbar", { name: /^Colina/ })).toHaveCount(0);
  });

  test("soltar una manija no cambia el encuadre si el trazado sigue entrando", async ({ page }) => {
    await openWorkshop(page);
    // Con E elegido el panel queda abierto: el lienzo no cambia de ancho durante la medición.
    const e = brakeEntry(page);
    await e.click();
    await expect(page.getByRole("complementary", { name: "Recta final" })).toBeVisible();
    await page.waitForTimeout(700);

    const a = page.getByRole("slider", { name: /Cima de la subida A/ });
    const b = page.getByRole("button", { name: /^Punto 2:/ });
    const beforeA = await center(a);
    const beforeB = await center(b);

    // E 20 m a la izquierda: el trazado se achica, pero sigue entrando en la vista.
    const from = await center(e);
    const pxPerMeter = (from.x - beforeB.x) / (328 - 80);
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(from.x - 20 * pxPerMeter, from.y, { steps: 8 });
    await page.mouse.up();
    await expect(e).toHaveAttribute("aria-valuetext", /308,0 m/);
    await page.waitForTimeout(700);

    // Misma escala (distancia A–B) y misma posición de A en pantalla.
    const afterA = await center(a);
    const afterB = await center(b);
    expect(Math.abs(afterA.x - beforeA.x)).toBeLessThanOrEqual(1);
    expect(Math.abs(afterA.y - beforeA.y)).toBeLessThanOrEqual(1);
    expect(Math.abs(afterB.x - afterA.x - (beforeB.x - beforeA.x))).toBeLessThanOrEqual(1);
  });

  test("arrastrar E a la izquierda solo acorta la recta final: el loop, la colina y A no se mueven y F se corre con E", async ({ page }) => {
    await openWorkshop(page);
    const e = brakeEntry(page);
    await e.click();
    await expect(page.getByRole("complementary", { name: "Recta final" })).toBeVisible();
    await page.waitForTimeout(700);

    const fixed = {
      A: page.getByRole("slider", { name: /Cima de la subida A/ }),
      C: handle(page, /Cima del loop/),
      D: page.getByRole("button", { name: /^Cresta de la colina/ })
    };
    const before = Object.fromEntries(await Promise.all(Object.entries(fixed).map(async ([name, locator]) => [name, await center(locator)])));
    const eBefore = await center(e);
    const fBefore = await center(brakeEnd(page));

    await page.mouse.move(eBefore.x, eBefore.y);
    await page.mouse.down();
    await page.mouse.move(eBefore.x - 60, eBefore.y, { steps: 8 });
    await page.mouse.up();
    await page.waitForTimeout(700);

    for (const [name, locator] of Object.entries(fixed)) {
      const after = await center(locator);
      expect(Math.abs(after.x - before[name].x), name).toBeLessThanOrEqual(1);
      expect(Math.abs(after.y - before[name].y), name).toBeLessThanOrEqual(1);
    }
    const eShift = (await center(e)).x - eBefore.x;
    const fShift = (await center(brakeEnd(page))).x - fBefore.x;
    expect(eShift).toBeLessThan(-30);
    expect(Math.abs(fShift - eShift)).toBeLessThanOrEqual(1);
  });

  test("arrastrar E más allá del borde derecho reencuadra al soltar: A y F quedan a la vista", async ({ page }) => {
    await openWorkshop(page);
    const e = brakeEntry(page);
    const from = await center(e);
    const viewport = page.viewportSize();
    if (!viewport) throw new Error("Sin viewport");

    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(viewport.width - 4, from.y, { steps: 10 });
    await page.mouse.up();
    // Soltar el arrastre no abre el panel (retoques): el lienzo conserva su ancho.
    await expect(page.getByRole("complementary")).toHaveCount(0);
    await page.waitForTimeout(900);

    const stage = await page.locator(".stage canvas").boundingBox();
    if (!stage) throw new Error("Lienzo sin caja");
    const a = await center(page.getByRole("slider", { name: /Cima de la subida A/ }));
    const f = await center(brakeEnd(page));
    expect(a.x).toBeGreaterThan(stage.x);
    expect(f.x).toBeLessThan(stage.x + stage.width);
  });

  test("al terminar un recorrido rechazado, el pin sube para no tapar al tren detenido; al principio queda en su lugar", async ({ page }) => {
    await openWorkshop(page);
    await chooseInPicker(page, /Loop circular/);
    const pin = page.getByRole("button", { name: /^Problema: Fuerza g demasiado alta/ });
    const halo = page.locator(".marker .halo").first();
    const timeline = page.getByRole("slider", { name: "Línea de tiempo del recorrido" });
    const rise = async () => (await center(halo)).y - (await center(pin)).y;

    await timeline.focus();
    await page.keyboard.press("Home");
    await expect.poll(rise).toBeLessThan(25);

    await page.keyboard.press("End");
    await expect.poll(rise).toBeGreaterThan(40);
  });

  test("después del recorrido guiado, la vista conservada al soltar una manija se reencuadra si el lienzo se angosta", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await openWorkshop(page);
    const e = brakeEntry(page);
    const from = await center(e);
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(from.x - 320, from.y, { steps: 10 });
    await page.mouse.up();
    // Soltar no abre el panel (retoques); un clic en E lo abre, como antes lo hacía soltar.
    await e.click();
    await expect(page.getByRole("complementary", { name: "Recta final" })).toBeVisible();
    await page.waitForTimeout(900);
    // El trazado más corto sigue entrando con el panel abierto: la vista quedó conservada, no reencuadrada.

    await openHelp(page, "Recorrido guiado");
    await page.getByRole("dialog", { name: "La pista" }).getByRole("button", { name: "Cerrar el recorrido" }).click();
    await expect(page.getByRole("dialog", { name: "La pista" })).toHaveCount(0);
    await page.waitForTimeout(300);
    await page.setViewportSize({ width: 1000, height: 900 });
    await page.waitForTimeout(900);

    const stage = await page.locator(".stage canvas").boundingBox();
    if (!stage) throw new Error("Lienzo sin caja");
    const f = await center(brakeEnd(page));
    expect(f.x).toBeLessThan(stage.x + stage.width);
  });

  test("cambiar de recorrido con una parte encuadrada llega al encuadre nuevo sin un salto final", async ({ page }) => {
    await openWorkshop(page);
    // Las áreas (salida y frenado) se encuadran con zoom; los elementos no.
    await selectBraking(page);
    await page.waitForTimeout(600);

    // Posición de F en cada cuadro mientras la cámara vuelve al encuadre.
    await page.evaluate(() => {
      const samples: number[] = [];
      (window as unknown as { samples: number[] }).samples = samples;
      const record = () => {
        const f = document.querySelector('[aria-label^="Fin de la zona de frenado"]');
        if (f) samples.push(f.getBoundingClientRect().x);
        if (samples.length < 120) requestAnimationFrame(record);
      };
      requestAnimationFrame(record);
    });
    // El loop circular encuadra distinto que el anexo: un destino calculado con la pista vieja saltaba ~180 px al final.
    await chooseInPicker(page, /Loop circular/);
    await page.waitForTimeout(2000);

    const samples = await page.evaluate(() => (window as unknown as { samples: number[] }).samples);
    const moves = samples.slice(1).map((x, index) => Math.abs(x - samples[index])).filter(move => move > 0.5);
    // Con una animación que frena, el último movimiento es chico; un salto al final no.
    expect(moves.at(-1) ?? 0).toBeLessThan(8);
  });

  test("en un teléfono bajo, la parte elegida se encuadra por encima de la hoja del panel", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 667 });
    await openWorkshop(page);

    // Tocar la vía entre E y F elige el frenado y lo encuadra; la hoja ocupa hasta el 60 % del alto.
    const e = await center(brakeEntry(page));
    const f = await center(brakeEnd(page));
    await page.mouse.click((e.x + f.x) / 2, e.y);
    const sheet = page.getByRole("complementary", { name: "Frenado" });
    await expect(sheet).toBeVisible();
    await page.waitForTimeout(900);

    const top = (await sheet.boundingBox())?.y ?? 0;
    expect((await center(brakeEntry(page))).y).toBeLessThan(top);
    expect((await center(brakeEnd(page))).y).toBeLessThan(top);
  });

  test("pasar de un loop seleccionado a «Bajada simple» cierra el panel y quita las manijas del loop", async ({ page }) => {
    await openWorkshop(page);

    await handle(page, /Cima del loop/).click();
    await expect(page.getByRole("complementary", { name: "Loop" })).toBeVisible();

    await chooseInPicker(page, /^Bajada simple ¿/);

    await expect(page.getByRole("complementary", { name: "Loop" })).toHaveCount(0);
    await expect(handle(page, /Cima del loop/)).toHaveCount(0);
    await expect(page.getByRole("button", { name: /^Bajada simple/ })).toBeVisible();
  });

  test("un pin abre el panel del problema: pasar sobre una corrección la previsualiza, el clic la aplica y «Deshacer» del aviso la deshace", async ({ page }) => {
    await openWorkshop(page);
    await chooseInPicker(page, /Loop circular/);
    await expect(verdict(page)).toContainText(/Rechazado: fuerza g demasiado alta/);

    await page.getByRole("button", { name: /^Problema: Fuerza g demasiado alta/ }).click();
    const panel = issuePanel(page);
    await expect(panel).toHaveAccessibleName(/Fuerza g demasiado alta/);
    await expect(panel.getByText("Por qué pasa")).toBeVisible();
    // Se llegó desde el pin: no hay a dónde volver.
    await expect(panel.getByRole("button", { name: "Volver al Dictamen" })).toHaveCount(0);
    const card = fixCards(page).first();
    await expect(card).toBeVisible({ timeout: 30_000 });
    await expect(panel.getByRole("button", { name: "Mostrar en la pista" })).toHaveCount(0);
    await expect(panel.getByRole("button", { name: "Aplicar" })).toHaveCount(0);

    await card.hover();
    await expect(card).toHaveAttribute("data-previewing", "true");

    await card.click();
    await expect(verdict(page)).toContainText("Aprobado");
    await expect(panel).toHaveCount(0);
    await notice(page, "Corrección aplicada").getByRole("button", { name: "Deshacer" }).click();
    await expect(verdict(page)).toContainText(/Rechazado/);
  });

  test("desde el Dictamen, el problema muestra «‹ Dictamen» y vuelve a la lista con el foco en ese problema", async ({ page }) => {
    await openWorkshop(page);
    await chooseInPicker(page, /Loop circular/);
    await verdict(page).click();
    const issues = page.getByRole("complementary", { name: "Dictamen" }).getByRole("list", { name: "Incumplimientos" });
    await issues.getByRole("button").first().click();
    const panel = issuePanel(page);
    await expect(panel).toBeVisible();
    await expect(page.getByRole("complementary", { name: "Dictamen" })).toHaveCount(0);

    await panel.getByRole("button", { name: "Volver al Dictamen" }).click();
    await expect(panel).toHaveCount(0);
    await expect(issues.getByRole("button").first()).toBeFocused();
  });

  test("el foco del teclado sobre una corrección la previsualiza y Enter la aplica", async ({ page }) => {
    await openWorkshop(page);
    await chooseInPicker(page, /Loop circular/);
    await page.getByRole("button", { name: /^Problema: Fuerza g demasiado alta/ }).click();
    const card = fixCards(page).first();
    await expect(card).toBeVisible({ timeout: 30_000 });

    await tabTo(page, card);
    await expect(card).toHaveAttribute("data-previewing", "true");
    await page.keyboard.press("Enter");
    await expect(verdict(page)).toContainText("Aprobado");
  });

  test("con el teclado, el pin lleva el foco al panel del problema, Tab llega enseguida a una corrección y Enter la aplica sin perder el foco", async ({ page }) => {
    await openWorkshop(page);
    await chooseInPicker(page, /Loop circular/);
    const pin = page.getByRole("button", { name: /^Problema: Fuerza g demasiado alta/ });
    await pin.focus();
    await page.keyboard.press("Enter");

    const panel = issuePanel(page);
    await expect(panel.getByRole("heading", { name: "Fuerza g demasiado alta" })).toBeFocused();
    const card = fixCards(page).first();
    await expect(card).toBeVisible({ timeout: 30_000 });
    // Título → cerrar → «Por qué pasa» → la primera corrección.
    for (let presses = 0; presses < 4 && !(await card.evaluate(element => element === document.activeElement)); presses++) {
      await page.keyboard.press("Tab");
    }
    await expect(card).toBeFocused();

    await page.keyboard.press("Enter");
    await expect(verdict(page)).toContainText("Aprobado");
    // El panel se cerró: el foco pasa a «Deshacer» del aviso, no a la página.
    await expect(notice(page, "Corrección aplicada").getByRole("button", { name: "Deshacer" })).toBeFocused();
  });

  test("con el teclado, un problema del Dictamen lleva el foco al panel del problema", async ({ page }) => {
    await openWorkshop(page);
    await chooseInPicker(page, /Loop circular/);
    await verdict(page).click();
    const item = page.getByRole("complementary", { name: "Dictamen" }).getByRole("list", { name: "Incumplimientos" }).getByRole("button").first();
    await item.focus();
    await page.keyboard.press("Enter");

    await expect(issuePanel(page).getByRole("heading", { name: "Fuerza g demasiado alta" })).toBeFocused();
  });

  test("mientras se audita un diseño nuevo, los problemas del dictamen anterior no se abren", async ({ page }) => {
    await openWorkshop(page);
    await chooseInPicker(page, /Loop circular/);
    await expect(verdict(page)).toContainText(/Rechazado/);
    await verdict(page).click();
    const issue = page.getByRole("complementary", { name: "Dictamen" }).getByRole("list", { name: "Incumplimientos" }).getByRole("button").first();
    await expect(issue).toBeEnabled();

    // El worker de auditoría queda ocupado 4 s: subir la cima A con el teclado da un diseño nuevo, que espera su
    // dictamen, y el Dictamen sigue mostrando los problemas del loop. (Se espera a que el bucle empiece antes de
    // pedir la auditoría. Deshacer no sirve: el diseño al que vuelve está en la caché y se muestra al instante.)
    const auditWorker = page.workers().find(worker => /audit/.test(worker.url()));
    expect(auditWorker).toBeTruthy();
    const busy = auditWorker!.evaluate(() => {
      const until = Date.now() + 4000;
      while (Date.now() < until);
    });
    await page.waitForTimeout(300);
    await handle(page, /Cima de la subida A/).press("ArrowUp");
    await expect(verdict(page)).toContainText(/Auditando/);

    await expect(issue).toBeDisabled();
    await issue.click({ force: true });
    await expect(issuePanel(page)).toHaveCount(0);

    await busy;
    await expect(verdict(page)).toContainText(/Rechazado/);
    await expect(issuePanel(page)).toHaveCount(0);
  });

  test("deshacer hacia un diseño ya auditado muestra su dictamen al instante, sin simular", async ({ page }) => {
    await openWorkshop(page);
    await chooseInPicker(page, /Loop circular/);
    await expect(verdict(page)).toContainText(/Rechazado/);

    // Con el worker de auditoría ocupado 4 s, una simulación nueva tendría que esperar: el anexo sale de la caché.
    const auditWorker = page.workers().find(worker => /audit/.test(worker.url()));
    expect(auditWorker).toBeTruthy();
    const busy = auditWorker!.evaluate(() => {
      const until = Date.now() + 4000;
      while (Date.now() < until);
    });
    await page.waitForTimeout(300);
    await page.keyboard.press("Control+z");
    await expect(verdict(page)).toContainText("Aprobado", { timeout: 1000 });

    await page.keyboard.press("Control+Shift+z");
    await expect(verdict(page)).toContainText(/Rechazado/, { timeout: 1000 });
    await busy;
  });

  test("A → B → A mientras se audita B: A queda lista para reproducir y el dictamen de B no la pisa", async ({ page }) => {
    await openWorkshop(page);
    const auditWorker = page.workers().find(worker => /audit/.test(worker.url()));
    expect(auditWorker).toBeTruthy();
    const busy = auditWorker!.evaluate(() => {
      const until = Date.now() + 4000;
      while (Date.now() < until);
    });
    await page.waitForTimeout(300);

    await handle(page, /Cima de la subida A/).press("ArrowUp");
    await expect(verdict(page)).toContainText(/Auditando/);
    await page.keyboard.press("Control+z");
    await expect(verdict(page)).toContainText("Aprobado", { timeout: 1000 });

    // Termina la auditoría de B: no reemplaza a A.
    await busy;
    await page.waitForTimeout(1000);
    await expect(verdict(page)).toContainText("Aprobado");
    const play = page.getByRole("button", { name: "Reproducir" });
    await expect(play).toBeEnabled();
    await play.click();
    await expect(page.getByRole("button", { name: "Pausar" })).toBeEnabled();
  });

  test("con una masa fuera de rango, una corrección no se aplica y el aviso dice por qué", async ({ page }) => {
    await openWorkshop(page);
    await chooseInPicker(page, /Loop circular/);
    await page.getByRole("button", { name: /Tren y pasajeros/ }).click();
    const mass = page.getByRole("complementary", { name: "Tren y pasajeros" }).getByRole("textbox", { name: "Masa de Ana" });
    await mass.fill("500");
    await mass.press("Enter");
    await expect(mass).toHaveAttribute("aria-invalid", "true");

    await page.getByRole("button", { name: /^Problema: Fuerza g demasiado alta/ }).click();
    const card = fixCards(page).first();
    await expect(card).toBeVisible({ timeout: 30_000 });
    await card.click();

    const avisos = page.getByRole("region", { name: "Avisos" });
    await expect(avisos.getByRole("alert")).toContainText(/No se aplicó la corrección/);
    await expect(notice(page, "Corrección aplicada")).toHaveCount(0);
    // Con la masa inválida el chip ya dice «Valor inválido»; la corrección no lo cambia.
    await expect(verdict(page)).not.toContainText("Aprobado");
    // El problema sigue abierto: nada cambió.
    await expect(issuePanel(page)).toBeVisible();

    await avisos.getByRole("alert").getByRole("button", { name: "Ver pasajeros" }).click();
    await expect(page.getByRole("complementary", { name: "Tren y pasajeros" })).toBeVisible();
  });

  test("cerrar y volver a abrir el mismo problema muestra las correcciones al instante", async ({ page }) => {
    await openWorkshop(page);
    await chooseInPicker(page, /Loop circular/);
    const pin = page.getByRole("button", { name: /^Problema: Fuerza g demasiado alta/ });
    await pin.click();
    await expect(fixCards(page).first()).toBeVisible({ timeout: 30_000 });
    await issuePanel(page).getByRole("button", { name: "Cerrar panel" }).click();
    await expect(issuePanel(page)).toHaveCount(0);

    await pin.click();
    await expect(fixCards(page).first()).toBeVisible({ timeout: 1000 });
    await expect(issuePanel(page).getByText(/Comprobando/)).toHaveCount(0);
  });

  test("si las correcciones no se descargan, el panel lo dice y permite reintentar", async ({ page }) => {
    const part = /IssuePanel[^/]*\.js/;
    await page.route(part, route => route.abort());
    await openWorkshop(page);
    await chooseInPicker(page, /Loop circular/);
    await page.getByRole("button", { name: /^Problema: Fuerza g demasiado alta/ }).click();
    const panel = issuePanel(page);
    await expect(panel.getByRole("alert")).toContainText("No se pudieron descargar las correcciones.");

    await page.unroute(part);
    await panel.getByRole("button", { name: "Reintentar" }).click();
    await expect(panel.getByRole("heading", { name: "Correcciones verificadas" })).toBeVisible();
  });

  test("con el medidor de fuerza g prendido, los avisos van debajo de él y no lo tapan (revisión de los retoques)", async ({ page }) => {
    await openWorkshop(page);
    const panel = await openView(page);
    await panel.getByRole("switch", { name: "Medidor de fuerza g" }).click();
    await page.keyboard.press("Escape");

    await chooseInPicker(page, /Loop circular/);
    const toast = await settledBox(toneNotice(page, "error", "Rechazado: fuerza g demasiado alta"));
    const stage = await page.locator(".stage").boundingBox();
    if (!toast || !stage) throw new Error("Sin caja");

    expect(toast.y).toBeGreaterThanOrEqual(stage.y + GAUGE_BOTTOM_PX + 8);
  });

  test("el aviso de una descarga desde el informe va al costado, abajo a la derecha, y compacto (revisión de los retoques)", async ({ page }) => {
    await page.route(/(pdfmake|vfs_fonts)[^/]*\.js/, route => route.abort());
    await openWorkshop(page);
    await verdict(page).click();
    await page.getByRole("button", { name: "Ver informe de certificación" }).click();
    const report = page.getByRole("dialog", { name: /Informe de certificación/ });
    await downloadFromReport(page, report, "Informe (PDF)");

    const alert = report.getByRole("alert").filter({ hasText: "No se pudo generar el PDF" });
    await expect(alert).toBeVisible();
    const box = await settledBox(alert);
    const viewport = page.viewportSize();
    if (!box || !viewport) throw new Error("Sin caja");
    expect(Math.round(box.width)).toBeLessThanOrEqual(NOTICE_MAX_WIDTH_PX);
    expect(Math.abs(viewport.width - (box.x + box.width) - 16)).toBeLessThanOrEqual(2);
  });

  test("los avisos van arriba a la derecha del lienzo, bajo «Vista», y son compactos; «Deshacer» deshace lo aplicado (retoques)", async ({ page }) => {
    await openWorkshop(page);
    await chooseInPicker(page, /Loop circular/);
    await expect(verdict(page)).toContainText(/Rechazado/);
    const rejected = await settledBox(toneNotice(page, "error", "Rechazado: fuerza g demasiado alta"));
    if (!rejected) throw new Error("Sin caja");
    // Título, detalle y «Ver problema»: antes 400 × 98 px al centro.
    expect(Math.round(rejected.width)).toBeLessThanOrEqual(NOTICE_MAX_WIDTH_PX);
    expect(Math.round(rejected.height)).toBeLessThanOrEqual(NOTICE_WITH_ACTION_MAX_HEIGHT_PX);

    await applyFirstCorrection(page);
    await expect(verdict(page)).toContainText("Aprobado");
    const toast = notice(page, "Corrección aplicada");
    await expect(toast).toBeVisible();

    const box = await settledBox(toast);
    const stage = await page.locator(".stage").boundingBox();
    const view = await page.getByRole("button", { name: "Vista", exact: true }).boundingBox();
    const telemetry = await page.locator(".telemetry-area").boundingBox();
    if (!box || !stage || !view || !telemetry) throw new Error("Sin caja");
    expect(Math.abs(stage.x + stage.width - (box.x + box.width) - CANVAS_INSET_PX)).toBeLessThanOrEqual(2);
    expect(box.y).toBeGreaterThanOrEqual(view.y + view.height);
    expect(box.y + box.height).toBeLessThanOrEqual(telemetry.y);
    expect(boxesCross(box, await page.getByRole("toolbar", { name: "Reproducción del recorrido" }).boundingBox())).toBe(false);
    expect(boxesCross(box, await page.getByRole("toolbar", { name: "Cámara" }).boundingBox())).toBe(false);
    expect(boxesCross(box, await page.getByRole("button", { name: "Ayuda", exact: true }).boundingBox())).toBe(false);

    await toast.getByRole("button", { name: "Deshacer" }).click();
    await expect(verdict(page)).toContainText(/Rechazado/);
    await expect(toast).toHaveCount(0);
  });

  /** Un aviso de la región «Avisos» por su tono y su texto (los del dictamen no tienen rol: los anuncia el botón). */
  const toneNotice = (page: Page, tone: string, text: string | RegExp) =>
    page.getByRole("region", { name: "Avisos" }).locator(`[data-tone="${tone}"]`).filter({ hasText: text });

  test("al aplicar una corrección, el aviso dice qué cambió, con ícono de éxito, «Deshacer» y cuenta regresiva (retoques)", async ({ page }) => {
    await openWorkshop(page);
    await chooseInPicker(page, /Loop circular/);

    await applyFirstCorrection(page);

    const toast = notice(page, "Corrección aplicada");
    await expect(toast).toHaveAttribute("data-tone", "success");
    await expect(toast.locator(".detail").first()).toHaveText(/.+: .+ → .+/);
    await expect(toast.getByRole("button", { name: "Deshacer" })).toBeVisible();
    await expect(toast.locator(".countdown")).toBeAttached();
  });

  test("un diseño rechazado avisa el motivo con «Ver problema», sin anunciarlo dos veces (retoques)", async ({ page }) => {
    await openWorkshop(page);

    await chooseInPicker(page, /Loop circular/);

    const rejected = toneNotice(page, "error", "Rechazado: fuerza g demasiado alta");
    await expect(rejected).toBeVisible();
    await expect(page.getByRole("region", { name: "Avisos" }).getByRole("alert")).toHaveCount(0);
    await rejected.getByRole("button", { name: "Ver problema" }).click();
    await expect(issuePanel(page)).toBeVisible();
    await expect(rejected).toHaveCount(0);
  });

  test("al volver a aprobar, el aviso del rechazo se va y el de lo aplicado no se repite con «Aprobado» (retoques)", async ({ page }) => {
    // Con el reloj quieto, el aviso no se vence solo: si se va, es porque el diseño aprobó.
    await page.clock.install();
    await openWorkshop(page);
    await chooseInPicker(page, /Loop circular/);
    const rejected = toneNotice(page, "error", "Rechazado: fuerza g demasiado alta");
    await expect(rejected).toBeVisible();

    await applyFirstCorrection(page);

    await expect(verdict(page)).toContainText("Aprobado");
    await expect(rejected).toHaveCount(0);
    await expect(notice(page, "Corrección aplicada")).toBeVisible();
    await expect(toneNotice(page, "success", /^Aprobado/)).toHaveCount(0);
  });

  test("una descarga avisa mientras se prepara y cuando está lista (retoques)", async ({ page }) => {
    // El motor del PDF tarda en llegar: se ve el aviso «en curso».
    await page.route(/(pdfmake|vfs_fonts)[^/]*\.js/, async route => {
      await new Promise(resolve => setTimeout(resolve, 1500));
      await route.continue();
    });
    await openWorkshop(page);
    await verdict(page).click();
    await page.getByRole("button", { name: "Descargar", exact: true }).click();

    const [download] = await Promise.all([
      page.waitForEvent("download"),
      (async () => {
        await page.getByRole("menuitem", { name: "Informe (PDF)" }).click();
        await expect(toneNotice(page, "progress", "Generando el PDF")).toBeVisible();
      })()
    ]);

    expect(download.suggestedFilename()).toMatch(/\.pdf$/);
    await expect(toneNotice(page, "success", "Informe descargado (PDF)")).toBeVisible();
    await expect(toneNotice(page, "progress", "Generando el PDF")).toHaveCount(0);
  });

  test("el botón del dictamen dice una sola palabra; el motivo es su nombre (retoques)", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await openWorkshop(page);
    await chooseInPicker(page, /Loop circular/);

    await expect(verdict(page).locator(".verdict-word")).toHaveText("Rechazado");
    await expect(verdict(page)).toHaveAccessibleName("Rechazado: fuerza g demasiado alta");
  });

  test("en el teléfono, el botón del dictamen es solo el ícono y los avisos no tapan la barra, «Vista» ni la pista (retoques)", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await openWorkshop(page);
    await chooseInPicker(page, /Loop circular/);

    await expect(verdict(page).locator(".verdict-word")).toBeHidden();
    await expect(verdict(page)).toHaveAccessibleName("Rechazado: fuerza g demasiado alta");
    const button = await verdict(page).boundingBox();
    expect(button && button.width >= 40 && button.height >= 40).toBe(true);

    const toast = await settledBox(toneNotice(page, "error", "Rechazado"));
    const bar = await page.locator(".bar").boundingBox();
    const view = await page.getByRole("button", { name: "Vista", exact: true }).boundingBox();
    const stage = await page.locator(".stage").boundingBox();
    if (!toast || !bar || !view || !stage) throw new Error("Sin cajas");
    expect(toast.y).toBeGreaterThanOrEqual(bar.y + bar.height);
    expect(toast.x + toast.width).toBeLessThanOrEqual(view.x);
    // Cabe en la franja de arriba que el encuadre deja sin pista (la fila de «Vista»).
    expect(toast.y + toast.height).toBeLessThanOrEqual(stage.y + TRACK_TOP_MARGIN_PX);
  });

  test("la región viva del dictamen no anuncia «Auditando…»: un dictamen que no cambia no se vuelve a decir (revisión final)", async ({ page }) => {
    await openWorkshop(page);
    const live = page.locator('.bar [role="status"]');
    await expect(live).toHaveText("Aprobado");
    await live.evaluate(element => {
      const said: string[] = [];
      Object.assign(window, { said });
      new MutationObserver(() => said.push(element.textContent ?? "")).observe(element, { childList: true, characterData: true, subtree: true });
    });

    // «Auditando…» dura un instante: lo registra el observador aunque la prueba no alcance a verlo.
    for (let press = 0; press < 3; press++) {
      await handle(page, /Cima de la subida A/).press("ArrowUp");
      await page.waitForTimeout(600);
      await expect(verdict(page)).toContainText("Aprobado");
    }

    expect(await page.evaluate(() => (window as unknown as { said: string[] }).said)).toEqual([]);
  });

  test("en el teléfono, el aviso más nuevo queda arriba: un error viejo no tapa el rechazo ni «Deshacer» (revisión final)", async ({ page }) => {
    /** El aviso se ve encima de los demás: lo que hay en su centro es suyo. */
    const onTop = (locator: Locator) =>
      locator.evaluate(element => {
        const box = element.getBoundingClientRect();
        const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
        return !!hit && element.contains(hit);
      });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.route(/(pdfmake|vfs_fonts)[^/]*\.js/, route => route.abort());
    await openWorkshop(page);
    await verdict(page).click();
    await page.getByRole("button", { name: "Descargar", exact: true }).click();
    await page.getByRole("menuitem", { name: "Informe (PDF)" }).click();
    await expect(toneNotice(page, "error", "No se pudo")).toBeVisible();
    await page.keyboard.press("Escape");

    await chooseInPicker(page, /Loop circular/);
    const rejected = toneNotice(page, "error", "Rechazado: fuerza g demasiado alta");
    await expect(rejected).toBeVisible();
    expect(await onTop(rejected)).toBe(true);

    await applyFirstCorrection(page);
    const undo = notice(page, "Corrección aplicada").getByRole("button", { name: "Deshacer" });
    await expect(undo).toBeVisible();
    expect(await onTop(undo)).toBe(true);
  });

  test("el aviso de deshacer se va si el diseño cambia por otra vía, y solo a los 8 s si no se lo toca", async ({ page }) => {
    await page.clock.install();
    await openWorkshop(page);
    await chooseInPicker(page, /Loop circular/);
    const toast = notice(page, "Corrección aplicada");

    await applyFirstCorrection(page);
    await expect(toast).toBeVisible();
    await handle(page, /Cima de la subida A/).press("ArrowUp");
    await expect(toast).toHaveCount(0);

    await page.keyboard.press("Control+z");
    await page.keyboard.press("Control+z");
    await expect(verdict(page)).toContainText(/Rechazado/);
    await applyFirstCorrection(page);
    await expect(toast).toBeVisible();
    await toast.hover();
    await page.clock.fastForward(9000);
    await expect(toast).toBeVisible();

    await page.mouse.move(5, 500);
    await page.clock.fastForward(9000);
    await expect(toast).toHaveCount(0);
  });

  test("Esc cierra el panel del problema y devuelve el foco al pin", async ({ page }) => {
    await openWorkshop(page);
    await chooseInPicker(page, /Loop circular/);
    await page.getByRole("button", { name: /Reglas/ }).click();
    await expect(page.getByRole("complementary", { name: "Reglas y precisión" })).toBeVisible();

    const pin = page.getByRole("button", { name: /^Problema:/ }).first();
    await pin.click();
    await expect(issuePanel(page)).toBeVisible();
    await expect(page.getByRole("complementary", { name: "Reglas y precisión" })).toHaveCount(0);

    await page.keyboard.press("Escape");
    await expect(issuePanel(page)).toHaveCount(0);
    await expect(pin).toBeFocused();
  });

  test("en el teléfono, donde la barra no muestra la masa, el panel de pasajeros la dice; en el escritorio no la repite", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await openWorkshop(page);
    await page.getByRole("button", { name: /Tren y pasajeros/ }).click();
    const panel = page.getByRole("complementary", { name: "Tren y pasajeros" });

    await expect(panel.getByText("Masa del tren: 582 kg")).toBeVisible();

    await page.setViewportSize({ width: 1440, height: 900 });
    await expect(panel.getByText("Masa del tren: 582 kg")).toBeHidden();
  });

  test("en el teléfono, un problema del Dictamen abre la hoja del problema con «‹ Dictamen»", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await openWorkshop(page);
    await chooseInPicker(page, /Loop circular/);
    await verdict(page).click();
    await page.getByRole("complementary", { name: "Dictamen" }).getByRole("list", { name: "Incumplimientos" }).getByRole("button").first().click();

    const panel = issuePanel(page);
    await expect(panel).toBeInViewport();
    await expect(panel.getByRole("button", { name: "Volver al Dictamen" })).toBeVisible();
    await expect(page.getByRole("complementary", { name: "Dictamen" })).toHaveCount(0);
  });

  test("cambiar el diseño con el panel del problema abierto lo cierra", async ({ page }) => {
    await openWorkshop(page);
    await chooseInPicker(page, /Loop circular/);
    await page.getByRole("button", { name: /^Problema:/ }).first().click();
    await expect(issuePanel(page)).toBeVisible();

    // Ctrl+Z vuelve al anexo: el problema era de otro diseño.
    await page.keyboard.press("Control+z");
    await expect(issuePanel(page)).toHaveCount(0);
    // Tampoco vuelve cuando llega el dictamen del diseño nuevo.
    await page.waitForTimeout(1500);
    await expect(issuePanel(page)).toHaveCount(0);
    await expect(page.getByRole("button", { name: /^Problema:/, expanded: true })).toHaveCount(0);
  });

  test("pasar el cursor por B muestra su lectura con el nombre del punto", async ({ page }) => {
    await openWorkshop(page);
    const b = page.getByRole("button", { name: /^Punto 2:/ });

    await b.hover();
    const tip = page.getByRole("tooltip");

    await expect(tip).toHaveCount(1);
    await expect(tip).toContainText("B · Entrada al loop");
    await expect(tip).toContainText(/v = \d+,\d m\/s · \d+,\d\d g · N = \d+,\d kN/);
    expect(boxesCross(await tip.boundingBox(), await b.boundingBox())).toBe(false);
    await expect(b).toHaveAttribute("aria-describedby", (await tip.getAttribute("id")) ?? "sin id");
    await expect(b).not.toHaveAttribute("title");

    await page.mouse.move(5, 300);
    await expect(tip).toHaveCount(0);
  });

  test("con el foco del teclado en C también aparece; mientras cambia el diseño se oculta y vuelve con el nuevo dictamen", async ({ page }) => {
    await openWorkshop(page);
    const c = handle(page, /Cima del loop C/);
    const tip = page.getByRole("tooltip");

    await tabTo(page, c);
    await expect(tip).toContainText("C · Cima del loop");
    const before = await tip.textContent();
    await page.evaluate(() => {
      const flag = window as unknown as { readoutGone: boolean };
      flag.readoutGone = false;
      new MutationObserver(() => {
        if (!document.querySelector("[role=tooltip]")) flag.readoutGone = true;
      }).observe(document.body, { childList: true, subtree: true });
    });
    await page.keyboard.press("ArrowUp");

    await expect(verdict(page)).toContainText(/Aprobado|Rechazado/);
    await expect(tip).toContainText("C · Cima del loop");
    await expect.poll(() => tip.textContent()).not.toBe(before);
    expect(await page.evaluate(() => (window as unknown as { readoutGone: boolean }).readoutGone)).toBe(true);
  });

  test("la lectura no tapa el menú del elemento", async ({ page }) => {
    await openWorkshop(page);
    const b = page.getByRole("button", { name: /^Punto 2:/ });

    await b.click();
    const menu = page.getByRole("toolbar", { name: "Punto 2" });
    await expect(menu).toBeVisible();
    await b.hover();
    const tip = page.getByRole("tooltip");

    await expect(tip).toContainText("B · Entrada al loop");
    expect(boxesCross(await tip.boundingBox(), await menu.boundingBox())).toBe(false);
    expect(boxesCross(await tip.boundingBox(), await b.boundingBox())).toBe(false);
  });

  test("la lectura queda encima de un pin que cae debajo de ella", async ({ page }) => {
    await openWorkshop(page);
    await page.getByRole("button", { name: /^Punto 2:/ }).click();
    await page.getByRole("toolbar", { name: "Punto 2" }).getByRole("button", { name: "Agregar lanzador" }).click();
    await expect(verdict(page)).toContainText("Rechazado");
    await page.keyboard.press("Escape");
    const pin = await page.getByRole("button", { name: /^Problema:/ }).first().boundingBox();

    await page.getByLabel(/^Fin de Lanzador 1/).hover();
    const tip = page.getByRole("tooltip");
    await expect(tip).toContainText("Lanzador 1 · salida");

    // El pin del despegue cae debajo de la tarjeta (si no, la prueba no prueba nada): en lo que comparten manda la tarjeta.
    const card = await tip.boundingBox();
    const left = Math.max(card!.x, pin!.x);
    const right = Math.min(card!.x + card!.width, pin!.x + pin!.width);
    const top = Math.max(card!.y, pin!.y);
    const bottom = Math.min(card!.y + card!.height, pin!.y + pin!.height);
    expect(right - left).toBeGreaterThan(4);
    expect(bottom - top).toBeGreaterThan(4);
    const onTop = await page.evaluate(([x, y]) => {
      // La tarjeta deja pasar el puntero; para preguntar qué se pinta encima, se la hace «tocable» un momento.
      (document.querySelector("[role=tooltip]") as HTMLElement).style.pointerEvents = "auto";
      return Boolean(document.elementFromPoint(x, y)?.closest("[role=tooltip]"));
    }, [(left + right) / 2, (top + bottom) / 2]);
    expect(onTop).toBe(true);
  });

  test("mientras se arrastra no hay lectura", async ({ page }) => {
    await openWorkshop(page);
    const e = await center(handle(page, /^Inicio de la zona de frenado E/));

    await page.mouse.move(e.x, e.y);
    await expect(page.getByRole("tooltip")).toHaveCount(1);
    await page.mouse.down();
    await page.mouse.move(e.x + 24, e.y, { steps: 4 });

    await expect(page.getByRole("tooltip")).toHaveCount(0);
    await expect(page.getByText(/E en x = /)).toBeVisible();
    await page.mouse.up();
  });

  test("la lectura de la sonda entra completa cerca del borde derecho", async ({ page }) => {
    await openWorkshop(page);
    const f = await center(brakeEnd(page));

    await page.mouse.move(f.x - 30, f.y - 1);

    const card = page.locator(".probe [role=tooltip]");
    await expect(card).toBeVisible();
    const box = await card.boundingBox();
    const stage = await page.locator(".stage").boundingBox();
    expect(box && stage && box.x + box.width <= stage.x + stage.width).toBe(true);
  });

  test("un problema abierto durante la reproducción sigue abierto cuando la reproducción termina", async ({ page }) => {
    await openWorkshop(page);
    await chooseInPicker(page, /Loop circular/);
    await expect(verdict(page)).toContainText(/Rechazado/);

    await page.getByRole("button", { name: "Reproducir" }).click();
    await verdict(page).click();
    await page.getByRole("complementary", { name: "Dictamen" }).getByRole("list", { name: "Incumplimientos" }).getByRole("button").first().click();
    const panel = issuePanel(page);
    await expect(panel).toBeVisible();

    // El loop circular se detiene en el loop: la reproducción termina sola en pocos segundos.
    await expect(page.getByRole("button", { name: "Repetir" })).toBeVisible({ timeout: 20_000 });
    await expect(panel).toBeVisible();
  });

  test("Espacio reproduce y pausa, también con la línea de tiempo enfocada", async ({ page }) => {
    await openWorkshop(page);
    await expect(page.getByRole("button", { name: "Reproducir" })).toBeEnabled();
    const time = page.locator(".pill .time");

    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
    await page.keyboard.press("Space");
    await expect(page.getByRole("button", { name: "Pausar" })).toBeVisible();
    await page.keyboard.press("Space");
    await expect(page.getByRole("button", { name: "Reproducir" })).toBeVisible();

    await page.getByRole("slider", { name: "Línea de tiempo del recorrido" }).focus();
    await page.keyboard.press("Space");
    await expect(page.getByRole("button", { name: "Pausar" })).toBeVisible();
    const before = playbackSeconds((await time.textContent()) ?? "");
    await expect.poll(async () => playbackSeconds((await time.textContent()) ?? "")).toBeGreaterThan(before);
    await page.keyboard.press("Space");
    await expect(page.getByRole("button", { name: "Reproducir" })).toBeVisible();
  });

  test("«Saltar al final» con el teclado no pierde el foco", async ({ page }) => {
    await openWorkshop(page);
    const end = page.getByRole("button", { name: "Saltar al final" });
    await expect(end).toBeEnabled();

    await end.focus();
    await page.keyboard.press("Enter");

    await expect(page.locator(".pill .time")).toHaveText(/^t = ([\d,]+) \/ \1 s$/);
    await expect(end).toBeFocused();
  });

  test("después de «Saltar al final», el play repite desde A", async ({ page }) => {
    await openWorkshop(page);
    const time = page.locator(".pill .time");

    await page.getByRole("button", { name: "Saltar al final" }).click();
    const [, head, duration] = /^t = ([\d,]+) \/ ([\d,]+) s$/.exec((await time.textContent())?.trim() ?? "") ?? [];
    expect(head).toBe(duration);

    await page.getByRole("button", { name: "Repetir" }).click();
    await expect(page.getByRole("button", { name: "Pausar" })).toBeVisible();
    const first = playbackSeconds(await time.textContent());
    expect(first).toBeLessThan(3);
    await expect.poll(async () => playbackSeconds(await time.textContent())).toBeGreaterThan(first);
  });

  test("reproducir desde un punto elegido", async ({ page }) => {
    await openWorkshop(page);
    const time = page.locator(".pill .time");

    await page.getByRole("slider", { name: "Línea de tiempo del recorrido" }).fill("10");
    await expect(time).toHaveText(/^t = 10,0 \//);

    await page.getByRole("button", { name: "Reproducir" }).click();
    await expect.poll(async () => playbackSeconds(await time.textContent())).toBeGreaterThan(10);
  });

  test("la línea de tiempo se maneja con el teclado", async ({ page }) => {
    await openWorkshop(page);
    const time = page.locator(".pill .time");
    const timeline = page.getByRole("slider", { name: "Línea de tiempo del recorrido" });

    await timeline.focus();
    for (let press = 0; press < 3; press++) await page.keyboard.press("ArrowRight");
    await expect(time).toHaveText(/^t = 3,0 \//);
    await expect(timeline).toHaveAttribute("aria-valuetext", /^3,0 s de [\d,]+ s$/);

    await page.keyboard.press("PageUp");
    await expect(time).toHaveText(/^t = 8,0 \//);
    await page.keyboard.press("ArrowLeft");
    await expect(time).toHaveText(/^t = 7,0 \//);

    await page.keyboard.press("End");
    const [, head, duration] = /^t = ([\d,]+) \/ ([\d,]+) s$/.exec((await time.textContent())?.trim() ?? "") ?? [];
    expect(head).toBe(duration);

    await page.keyboard.press("Home");
    await expect(time).toHaveText(/^t = 0,0 \//);
  });

  test("al llegar al final de un recorrido rechazado, el pin avisa", async ({ page }) => {
    await openWorkshop(page);
    await chooseInPicker(page, /Loop circular/);
    await expect(verdict(page)).toContainText(/Rechazado/);

    await page.getByRole("button", { name: "Saltar al final" }).click();

    await expect(page.locator(".pin.ping").first()).toBeVisible();
  });

  test("el Dictamen ya no tiene «Reproducir desde A»", async ({ page }) => {
    await openWorkshop(page);
    await verdict(page).click();
    const panel = page.getByRole("complementary", { name: "Dictamen" });
    await expect(panel.locator(".badge")).toBeVisible();

    await expect(panel.getByRole("button", { name: /Reproducir desde A/ })).toHaveCount(0);
  });

  test("a 390 px, la píldora de un recorrido de 120 s no desborda", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await openWorkshop(page);
    await chooseInPicker(page, /Resorte ideal/);
    await expect(verdict(page)).toContainText(/Rechazado/);

    await page.getByRole("button", { name: "Saltar al final" }).click();
    await expect(page.locator(".pill .time")).toHaveText("t = 120,0 / 120,0 s");

    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
    const pill = await page.locator(".pill").boundingBox();
    expect(pill && pill.x >= 0 && pill.x + pill.width <= 390).toBe(true);
    const text = await page.locator(".pill .time").evaluate(element => element.scrollWidth <= element.clientWidth);
    expect(text).toBe(true);
  });

  test("las gráficas muestran el recorrido completo antes de reproducir", async ({ page }) => {
    await openWorkshop(page);
    const time = page.locator(".pill .time");
    await expect(time).toHaveText(/^t = 0,0 \/ [\d,]+ s$/);
    const [, duration] = /\/ ([\d,]+) s$/.exec((await time.textContent())?.trim() ?? "") ?? [];

    const toggle = page.getByRole("button", { name: "Gráficas", exact: true });
    if ((await toggle.getAttribute("aria-expanded")) !== "true") await toggle.click();

    await expect(page.locator(".telemetry").getByRole("img", { name: new RegExp(`en función del tiempo, de 0 a ${duration} s$`) }).first()).toBeVisible();
  });

  test("en la gráfica, lo recorrido va sólido y lo que falta tenue", async ({ page }) => {
    await openWorkshop(page);
    const toggle = page.getByRole("button", { name: "Gráficas", exact: true });
    if ((await toggle.getAttribute("aria-expanded")) !== "true") await toggle.click();
    const time = page.locator(".pill .time");
    await expect(time).toHaveText(/^t = 0,0 \/ [\d,]+ s$/);
    const duration = Number(/\/ ([\d,]+) s$/.exec((await time.textContent())?.trim() ?? "")?.[1].replace(",", "."));

    await page.getByRole("slider", { name: "Línea de tiempo del recorrido" }).fill(String(duration / 2));

    // Píxeles del color primario de la curva (dominante azul-violeta), sólidos o al 30 %, en una franja
    // claramente antes del cabezal (10–40 % del ancho) y otra claramente después (60–90 %).
    const pixels = () =>
      page.locator(".telemetry canvas").first().evaluate(canvas => {
        const { width, height } = canvas as HTMLCanvasElement;
        const data = (canvas as HTMLCanvasElement).getContext("2d")!.getImageData(0, 0, width, height).data;
        const count = (from: number, to: number) => {
          const found = { solid: 0, faded: 0 };
          for (let y = 0; y < height; y++) {
            for (let x = Math.round(width * from); x < Math.round(width * to); x++) {
              const [r, g, b, a] = data.subarray((y * width + x) * 4, (y * width + x) * 4 + 4);
              if (b < r + 40 || b < g + 60) continue;
              if (a >= 230) found.solid++;
              else if (a >= 40 && a <= 140) found.faded++;
            }
          }
          return found;
        };
        return { played: count(0.1, 0.4), remaining: count(0.6, 0.9) };
      });

    await expect.poll(async () => (await pixels()).remaining.solid).toBe(0);
    const { played, remaining } = await pixels();
    expect(played.solid).toBeGreaterThan(20);
    expect(remaining.faded).toBeGreaterThan(20);
  });

  test("al reproducir, las lecturas cambian a lo sumo diez veces por segundo", async ({ page }) => {
    await openWorkshop(page);
    const speed = page.locator(".telemetry .readings div").filter({ hasText: "Rapidez" }).locator("dd");
    await expect(page.getByRole("button", { name: "Reproducir" })).toBeEnabled();

    await speed.evaluate(element => {
      const counter = window as unknown as { readingChanges: number };
      counter.readingChanges = 0;
      new MutationObserver(() => counter.readingChanges++).observe(element, { characterData: true, childList: true, subtree: true });
    });
    await page.getByRole("button", { name: "Reproducir" }).click();
    await page.waitForTimeout(2000);
    await page.getByRole("button", { name: "Pausar" }).click();

    // A 60 cuadros por segundo serían ~120 cambios; renovadas cada 100 ms, a lo sumo ~20 (con margen, 30).
    const changes = await page.evaluate(() => (window as unknown as { readingChanges: number }).readingChanges);
    expect(changes).toBeGreaterThan(5);
    expect(changes).toBeLessThanOrEqual(30);
  });

  test("las lecturas siguen al cabezal", async ({ page }) => {
    await openWorkshop(page);
    const speed = page.locator(".telemetry .readings div").filter({ hasText: "Rapidez" }).locator("dd");
    const atA = await speed.textContent();

    await page.getByRole("slider", { name: "Línea de tiempo del recorrido" }).fill("10");

    await expect(page.locator(".pill .time")).toHaveText(/^t = 10,0 \//);
    await expect(speed).not.toHaveText(atA ?? "");
  });

  test("deshacer con el teclado quita la lectura de la pista vieja", async ({ page }) => {
    await openWorkshop(page);
    await dragBrakeEndTowardsEntry(page);
    await expect(verdict(page)).toContainText("Rechazado");

    const e = await center(brakeEntry(page));
    await page.mouse.move(e.x - 60, e.y - 1);
    await expect(page.locator(".probe")).toHaveCount(1);

    await page.keyboard.press("Control+z");
    await expect(verdict(page)).toContainText("Aprobado");
    await expect(page.locator(".probe")).toHaveCount(0);
  });

  test("pasar el cursor por la vía muestra v, g y N en ese punto", async ({ page }) => {
    await openWorkshop(page);
    const e = await center(brakeEntry(page));

    await page.mouse.move(e.x - 60, e.y - 1);

    const probe = page.locator(".probe [role=tooltip]");
    await expect(probe).toContainText("Recta");
    await expect(probe).toContainText(/v = \d+,\d m\/s · \d+,\d\d g · N = \d+,\d kN/);
  });

  test("Vista prende y apaga la franja de fuerza g y se acuerda al volver", async ({ page }) => {
    await openWorkshop(page);
    const panel = await openView(page);
    const ribbon = panel.getByRole("switch", { name: "Franja de fuerza g" });
    const colors = panel.getByRole("list", { name: "Colores de la franja de fuerza g" });

    await expect(ribbon).toHaveAttribute("aria-checked", "true");
    await expect(colors.getByRole("listitem")).toHaveCount(4);
    await ribbon.click();
    await expect(ribbon).toHaveAttribute("aria-checked", "false");
    await expect(colors).toHaveCount(0);

    await page.reload();
    await page.getByRole("button", { name: /Diseñar y certificar/ }).click();
    await expect(verdict(page)).toContainText(/Aprobado|Rechazado/, { timeout: 15_000 });
    const again = await openView(page);
    await expect(again.getByRole("switch", { name: "Franja de fuerza g" })).toHaveAttribute("aria-checked", "false");
  });

  test("Vista lista sus seis capas: franja, tramos, estela y paisaje prendidos; flechas y medidor apagados", async ({ page }) => {
    await openWorkshop(page);
    const panel = await openView(page);
    const switches = panel.getByRole("switch");

    await expect(switches).toHaveText(["Franja de fuerza g", "Nombres de tramos", "Estela del tren", "Flechas de fuerzas", "Medidor de fuerza g", "Paisaje"]);
    const checked = await switches.evaluateAll(elements => elements.map(element => element.getAttribute("aria-checked")));
    expect(checked).toEqual(["true", "true", "true", "false", "false", "true"]);
  });

  test("con las flechas prendidas, Vista muestra sus siete fuerzas", async ({ page }) => {
    await openWorkshop(page);
    const panel = await openView(page);
    const legend = panel.getByRole("list", { name: "Fuerzas sobre el carro delantero" });

    await expect(legend).toHaveCount(0);
    await panel.getByRole("switch", { name: "Flechas de fuerzas" }).click();

    await expect(legend.getByRole("listitem")).toHaveCount(7);
    await expect(legend).toContainText("Peso");
    await expect(legend).toContainText("Arrastre del aire");
    await expect(legend).toContainText("Frenos (estación y de ajuste)");
  });

  test("Vista se cierra con Esc, con un clic afuera o con su botón", async ({ page }) => {
    await openWorkshop(page);
    const trigger = page.getByRole("button", { name: "Vista", exact: true });

    let panel = await openView(page);
    await panel.getByRole("switch", { name: "Paisaje" }).focus();
    await page.keyboard.press("Escape");
    await expect(panel).toBeHidden();
    await expect(trigger).toBeFocused();

    panel = await openView(page);
    const canvas = await page.locator("canvas").first().boundingBox();
    expect(canvas).toBeTruthy();
    if (!canvas) return;
    await page.mouse.click(canvas.x + canvas.width / 2, canvas.y + 90);
    await expect(panel).toBeHidden();

    panel = await openView(page);
    await trigger.click();
    await expect(panel).toBeHidden();
  });

  test("Esc en Vista no cierra el panel lateral abierto", async ({ page }) => {
    await openWorkshop(page);
    await page.getByRole("button", { name: /Reglas/ }).click();
    const rules = page.getByRole("complementary", { name: "Reglas y precisión" });
    await expect(rules).toBeVisible();

    const panel = await openView(page);
    await panel.getByRole("switch", { name: "Paisaje" }).focus();
    await page.keyboard.press("Escape");

    await expect(panel).toBeHidden();
    await expect(rules).toBeVisible();
  });

  test("Vista con el teclado", async ({ page }) => {
    await openWorkshop(page);
    const trigger = page.getByRole("button", { name: "Vista", exact: true });

    await trigger.focus();
    await page.keyboard.press("Enter");
    const panel = page.getByRole("dialog", { name: "Vista" });
    await expect(panel).toBeVisible();
    await page.keyboard.press("Tab");
    const first = panel.getByRole("switch", { name: "Franja de fuerza g" });
    await expect(first).toBeFocused();
    await page.keyboard.press("Space");

    await expect(first).toHaveAttribute("aria-checked", "false");
    await expect(panel).toBeVisible();
  });

  test("salir de Vista con Tab la cierra y Ctrl+Z vuelve a andar", async ({ page }) => {
    await openWorkshop(page);
    const undo = page.getByRole("button", { name: "Deshacer", exact: true });
    await tabTo(page, handle(page, /Cima del loop C/));
    await page.keyboard.press("ArrowUp");
    await expect(undo).toBeEnabled();
    const trigger = page.getByRole("button", { name: "Vista", exact: true });
    const panel = page.getByRole("dialog", { name: "Vista" });

    await trigger.focus();
    await page.keyboard.press("Enter");
    await expect(panel).toBeVisible();
    for (let presses = 0; presses < 20; presses++) {
      await page.keyboard.press("Tab");
      if ((await panel.isHidden()) || !(await panel.evaluate(element => element.contains(document.activeElement)))) break;
    }

    await expect(panel).toBeHidden();
    await page.keyboard.press("Control+z");
    await expect(undo).toBeDisabled();
  });

  test("en el teléfono Vista es solo el ícono y su panel entra", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await openWorkshop(page);
    const trigger = page.getByRole("button", { name: "Vista", exact: true });

    await expect(trigger.getByText("Vista")).toBeHidden();
    const panel = await openView(page);
    await panel.locator("summary", { hasText: "Puntos de la pista" }).click();
    const box = await panel.boundingBox();

    expect(box).toBeTruthy();
    if (!box) return;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(390);
    expect(box.y + box.height).toBeLessThanOrEqual(844);
  });

  test("el panel de pasajeros cambia la cantidad, el peinado y la masa sin salir del taller", async ({ page }) => {
    await openWorkshop(page);
    await dragBrakeEndTowardsEntry(page, 60);
    const designed = await brakeEnd(page).getAttribute("aria-valuenow");

    await page.getByRole("button", { name: /2 pasajeros, 582 kg/ }).click();
    const panel = page.getByRole("complementary", { name: "Tren y pasajeros" });

    // Tres pasajeros: un carrito (425 kg) más 75 + 82 + 64 kg.
    await setPassengerCount(panel, 3);
    await expect(page.getByRole("button", { name: /3 pasajeros, 646 kg/ })).toBeVisible();

    await panel.getByRole("button", { name: /^Luis/ }).click();
    await panel.getByRole("tab", { name: "Cabello" }).click();
    const long = panel.getByRole("button", { name: "Largo" });
    await long.click();
    await expect(long).toHaveAttribute("aria-pressed", "true");

    const mass = panel.getByLabel("Masa de Luis");
    await mass.fill("90");
    await mass.press("Enter");
    await expect(page.getByRole("button", { name: /3 pasajeros, 654 kg/ })).toBeVisible();

    // Todo pasó dentro del panel: no hay otra pantalla y el diseño sigue igual.
    await expect(page.getByRole("main")).toHaveCount(1);
    await expect(brakeEnd(page)).toHaveAttribute("aria-valuenow", designed ?? "");
  });

  test("en el trazado del anexo, el punto del loop se arrastra en 2D, se vuelve a auditar y un Ctrl+Z lo deshace", async ({ page }) => {
    await openWorkshop(page);
    const point = page.getByRole("button", { name: /^Punto 2:/ });
    await expect(point).toHaveAccessibleName(/x 80,0 m, altura 0,0 m/);

    const from = await center(point);
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(from.x + 30, from.y - 25, { steps: 8 });
    await page.mouse.up();

    // Se movió en las dos direcciones a la vez.
    await expect(point).not.toHaveAccessibleName(/x 80,0 m/);
    await expect(point).not.toHaveAccessibleName(/altura 0,0 m/);
    await expect(verdict(page)).toContainText(/Aprobado|Rechazado/);

    await page.keyboard.press("Control+z");
    await expect(point).toHaveAccessibleName(/x 80,0 m, altura 0,0 m/);
  });

  test("la mini barra agrega una colina después de un punto, la borra y un Ctrl+Z la devuelve en un paso", async ({ page }) => {
    await openWorkshop(page);
    const crests = page.getByRole("button", { name: /^Cresta de la colina/ });
    await expect(crests).toHaveCount(1);

    await page.getByRole("button", { name: /^Punto 2:/ }).click();
    await page.getByRole("toolbar", { name: "Punto 2" }).getByRole("button", { name: "Agregar colina" }).click();
    await expect(crests).toHaveCount(2);

    // La colina nueva queda elegida: su barra la borra.
    await page.getByRole("toolbar", { name: /^Colina/ }).getByRole("button", { name: "Borrar colina" }).click();
    await expect(crests).toHaveCount(1);

    await page.keyboard.press("Control+z");
    await expect(crests).toHaveCount(2);
    await expect(verdict(page)).toContainText(/Aprobado|Rechazado/);
  });

  test("doble clic sobre la vía del anexo agrega un punto", async ({ page }) => {
    await openWorkshop(page);
    const points = page.getByRole("button", { name: /^Punto \d+:/ });
    await expect(points).toHaveCount(1);

    // Punto 2 está en x = 80 m y la manija E en 328 m: se hace doble clic en la recta final, cerca de 300 m.
    const point = await center(page.getByRole("button", { name: /^Punto 2:/ }));
    const e = await center(brakeEntry(page));
    const pxPerMeter = (e.x - point.x) / (328 - 80);
    await page.mouse.dblclick(e.x - 28 * pxPerMeter, e.y);

    await expect(points).toHaveCount(2);
    // Los puntos se numeran por su lugar en el trazado (A, el loop, la colina…): el nuevo es el 4.
    await expect(page.getByRole("button", { name: /^Punto 4: x (29\d|30\d)/ })).toBeVisible();
  });

  test("tocar el loop abre su panel con sliders de x, altura, h_L y R, y el slider de R sigue h_L/2", async ({ page }) => {
    await openWorkshop(page);

    // Clic sobre la vía del loop, junto a su cima (no sobre la manija).
    const top = await center(handle(page, /Cima del loop/));
    await page.mouse.click(top.x + 14, top.y + 4);
    const panel = page.getByRole("complementary", { name: "Loop" });
    await expect(panel).toBeVisible();
    for (const name of ["Posición horizontal", "Altura", "Altura del loop", "Radio en la cima"]) {
      await expect(panel.getByRole("slider", { name, exact: true })).toBeVisible();
    }

    const height = panel.getByRole("textbox", { name: "Altura del loop" });
    await height.fill("14");
    await height.press("Enter");
    await panel.getByRole("slider", { name: "Radio en la cima" }).focus();
    await page.keyboard.press("End");
    await expect(panel.getByRole("textbox", { name: "Radio en la cima" })).toHaveValue("7,00");
  });

  test("μ se edita desde el panel de la salida (A)", async ({ page }) => {
    await openWorkshop(page);

    // Clic sobre la caída inicial, entre A y el punto del loop.
    const a = await center(page.getByRole("slider", { name: /Cima de la subida A/ }));
    const b = await center(page.getByRole("button", { name: /^Punto 2:/ }));
    await page.mouse.click(a.x + (b.x - a.x) * 0.3, a.y + (b.y - a.y) * 0.3);
    const panel = page.getByRole("complementary", { name: "Salida" });
    await expect(panel).toBeVisible();

    const friction = panel.getByRole("textbox", { name: /Fricción/ });
    await friction.fill("0,02");
    await friction.press("Enter");
    await expect(friction).toHaveValue("0,020");
    await expect(panel).toContainText(/la fricción disipa \d+ %/);
  });

  test("la mini barra agrega un lanzador, su panel cambia la potencia y cada cosa se deshace en un paso", async ({ page }) => {
    await openWorkshop(page);
    const boosters = page.getByRole("button", { name: /^Lanzador 1: inicio/ });
    await expect(boosters).toHaveCount(0);

    await page.getByRole("button", { name: /^Punto 2:/ }).click();
    await page.getByRole("toolbar", { name: "Punto 2" }).getByRole("button", { name: "Agregar lanzador" }).click();
    await expect(boosters).toHaveCount(1);
    const panel = page.getByRole("complementary", { name: "Lanzador" });
    await expect(panel).toBeVisible();

    const power = panel.getByRole("textbox", { name: "Potencia" });
    await expect(power).toHaveValue("300");
    await power.fill("450");
    await power.press("Enter");
    await expect(power).toHaveValue("450");
    await expect(verdict(page)).toContainText(/Aprobado|Rechazado/);

    // Fuera del campo (dentro, Ctrl+Z deshace el texto): el primero devuelve la potencia; el segundo quita el lanzador.
    await power.press("Escape");
    await page.keyboard.press("Control+z");
    await expect(boosters).toHaveCount(1);
    await page.keyboard.press("Control+z");
    await expect(boosters).toHaveCount(0);
  });

  test("el lanzador se dibuja sobre su tramo, se recorre entero y no hay errores de consola", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", error => errors.push(error.message));
    await openWorkshop(page);

    await page.getByRole("button", { name: /^Punto 2:/ }).click();
    await page.getByRole("toolbar", { name: "Punto 2" }).getByRole("button", { name: "Agregar frenos de ajuste" }).click();
    await expect(page.getByRole("button", { name: /^Frenos de ajuste 1: inicio/ })).toHaveCount(1);
    await expect(verdict(page)).toContainText(/Aprobado|Rechazado/);

    // Reproducir un rato (el tren cruza la zona) y saltar al final.
    await page.getByRole("button", { name: "Reproducir" }).click();
    await page.waitForTimeout(1500);
    await page.getByRole("button", { name: "Pausar" }).click();
    await page.getByRole("button", { name: "Saltar al final" }).click();

    expect(errors).toEqual([]);
  });

  test("la potencia de la subida en «Salida» sigue a la masa del tren", async ({ page }) => {
    await openWorkshop(page);
    const openStart = async () => {
      const a = await center(page.getByRole("slider", { name: /Cima de la subida A/ }));
      const b = await center(page.getByRole("button", { name: /^Punto 2:/ }));
      await page.mouse.click(a.x + (b.x - a.x) * 0.3, a.y + (b.y - a.y) * 0.3);
      const panel = page.getByRole("complementary", { name: "Salida" });
      await expect(panel).toBeVisible();
      return (await panel.getByRole("status").filter({ hasText: /kW/ }).textContent()) ?? "";
    };
    const before = await openStart();

    // Tres pasajeros: el tren pasa de 582 kg a 646 kg.
    await page.getByRole("button", { name: /2 pasajeros, 582 kg/ }).click();
    await setPassengerCount(page.getByRole("complementary", { name: "Tren y pasajeros" }), 3);
    await expect(page.getByRole("button", { name: /3 pasajeros, 646 kg/ })).toBeVisible();
    await page.keyboard.press("Escape");

    const after = await openStart();
    expect(after).not.toBe(before);
  });

  test("la estimación muestra el ciclo y los pasajeros por hora y cambia con el tiempo en la estación", async ({ page }) => {
    await openWorkshop(page);
    await page.getByRole("button", { name: /Estimación/ }).click();
    const panel = page.getByRole("complementary", { name: "Estimación" });
    const capacity = panel.getByText(/pasajeros\/h/);
    await expect(capacity).toBeVisible();
    await expect(panel).toContainText(/kWh/);
    await expect(panel).toContainText(/Columnas/);
    const before = await capacity.textContent();

    const station = panel.getByRole("textbox", { name: "Tiempo en la estación" });
    await station.fill("120");
    await station.press("Enter");

    await expect(capacity).not.toHaveText(before ?? "");
    const value = (text: string | null) => Number((text ?? "").replace(/\D/g, ""));
    expect(value(await capacity.textContent())).toBeLessThan(value(before));
  });

  test("con cinco pasajeros el tren tiene dos carros y el informe lo dice", async ({ page }) => {
    await openWorkshop(page);
    await page.getByRole("button", { name: /2 pasajeros, 582 kg/ }).click();
    // Cuatro asientos por carro: el quinto pasajero pide el segundo (2 × 425 kg más 75 + 82 + 64 + 70 + 75 kg).
    await setPassengerCount(page.getByRole("complementary", { name: "Tren y pasajeros" }), 5);
    await expect(page.getByRole("button", { name: /5 pasajeros, 1\s?216 kg/ })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(verdict(page)).toContainText(/Aprobado|Rechazado/);

    await verdict(page).click();
    await page.getByRole("complementary", { name: "Dictamen" }).getByRole("button", { name: "Ver informe de certificación" }).click();
    await expect(page.getByRole("dialog", { name: /Informe de certificación/ })).toContainText("2 carros · 5 pasajeros");
  });

  test("con seis carros se llenan los 24 asientos y el informe lo dice", async ({ page }) => {
    await openWorkshop(page);
    await page.getByRole("button", { name: /2 pasajeros, 582 kg/ }).click();
    const panel = page.getByRole("complementary", { name: "Tren y pasajeros" });
    await panel.getByRole("radio", { name: "6 carros" }).click();
    await expect(panel.getByRole("button", { name: /Asiento libre/ })).toHaveCount(22);

    await panel.getByRole("button", { name: "Llenar los 24 asientos" }).click();

    // 6 × 425 kg más 75 + 82 + 64 + 70 kg y 20 pasajeros de 75 kg.
    await expect(page.getByRole("button", { name: /24 pasajeros, 4\s?341 kg/ })).toBeVisible();
    await expect(panel.getByRole("button", { name: /Asiento libre/ })).toHaveCount(0);
    await expect(panel.getByRole("group", { name: /^Carro \d$/ })).toHaveCount(6);
    await page.keyboard.press("Escape");
    await expect(verdict(page)).toContainText(/Aprobado|Rechazado/);

    await verdict(page).click();
    await page.getByRole("complementary", { name: "Dictamen" }).getByRole("button", { name: "Ver informe de certificación" }).click();
    await expect(page.getByRole("dialog", { name: /Informe de certificación/ })).toContainText("6 carros · 24 pasajeros");
  });

  test("tocar un asiento libre sienta pasajeros hasta ese asiento", async ({ page }) => {
    await openWorkshop(page);
    await page.getByRole("button", { name: /2 pasajeros, 582 kg/ }).click();
    const panel = page.getByRole("complementary", { name: "Tren y pasajeros" });

    await panel.getByRole("button", { name: /Asiento libre/ }).last().click();

    await expect(page.getByRole("button", { name: /4 pasajeros, 716 kg/ })).toBeVisible();
    await expect(panel.getByRole("textbox", { name: "Cantidad de pasajeros" })).toHaveValue("4");
    await panel.getByRole("button", { name: "Quitar un pasajero" }).click();
    await expect(page.getByRole("button", { name: /3 pasajeros, 646 kg/ })).toBeVisible();
  });

  test("se eligen cinco carros con dos pasajeros: los vacíos suman su masa y el informe lo dice", async ({ page }) => {
    await openWorkshop(page);
    await page.getByRole("button", { name: /2 pasajeros, 582 kg/ }).click();
    const panel = page.getByRole("complementary", { name: "Tren y pasajeros" });
    await panel.getByRole("radio", { name: "5 carros" }).click();
    // 5 × 425 kg más 75 + 82 kg.
    await expect(page.getByRole("button", { name: /2 pasajeros, 2\s?282 kg/ })).toBeVisible();
    await expect(panel.getByRole("radio", { name: "5 carros" })).toHaveAttribute("aria-checked", "true");
    await page.keyboard.press("Escape");
    await expect(verdict(page)).toContainText(/Aprobado|Rechazado/);

    await verdict(page).click();
    await page.getByRole("complementary", { name: "Dictamen" }).getByRole("button", { name: "Ver informe de certificación" }).click();
    await expect(page.getByRole("dialog", { name: /Informe de certificación/ })).toContainText("5 carros · 2 pasajeros");
  });

  test("los paneles no tienen un subtítulo que repita su título o su contenido; el del problema dice solo cuándo", async ({ page }) => {
    await openWorkshop(page);
    const subtitle = (name: string | RegExp) => page.getByRole("complementary", { name }).locator("header .heading p");

    await page.getByRole("button", { name: "Reglas", exact: true }).click();
    await expect(page.getByRole("complementary", { name: "Reglas y precisión" })).toBeVisible();
    await expect(subtitle("Reglas y precisión")).toHaveCount(0);
    await page.getByRole("button", { name: "Estimación", exact: true }).click();
    await expect(subtitle("Estimación")).toHaveCount(0);
    await page.getByRole("button", { name: /Tren y pasajeros/ }).click();
    await expect(subtitle("Tren y pasajeros")).toHaveCount(0);
    await verdict(page).click();
    await page.getByRole("complementary", { name: "Dictamen" }).getByRole("button", { name: "Optimizar el diseño" }).click();
    await expect(subtitle("Optimizar")).toHaveCount(0);
    await expect(page.getByRole("complementary", { name: "Optimizar" })).not.toContainText("sin dejar de aprobar");

    await chooseInPicker(page, /Loop circular/);
    await page.getByRole("button", { name: /^Problema: Fuerza g demasiado alta/ }).click();
    await expect(issuePanel(page).locator("header .heading p")).toHaveText(/^a los \d+,\d s$/);
  });

  test("el dictamen no repite la regla ni la lista de incumplimientos", async ({ page }) => {
    await openWorkshop(page);
    await verdict(page).click();
    const panel = page.getByRole("complementary", { name: "Dictamen" });
    await expect(panel.locator(".badge")).toHaveText(/^\s*APROBADO\s*$/);

    // Elegir otro trazado cierra el panel: se vuelve a abrir con el dictamen nuevo.
    await chooseInPicker(page, /Loop circular/);
    await expect(verdict(page)).toContainText("Rechazado");
    await verdict(page).click();
    await expect(panel.locator(".badge")).toHaveText(/^\s*RECHAZADO\s*$/);
    await expect(panel.getByRole("list", { name: "Incumplimientos" }).locator("small").first()).not.toContainText("≤");
  });

  test("el menú del punto y su panel no repiten el texto visible", async ({ page }) => {
    await openWorkshop(page);
    await page.getByRole("button", { name: /^Punto 2:/ }).click();
    const menu = page.getByRole("toolbar", { name: "Punto 2" });
    await expect(menu).toBeVisible();

    for (const button of await menu.getByRole("button").all()) {
      expect(await button.getAttribute("title")).toBeNull();
      expect(await button.getAttribute("aria-label")).toBeNull();
    }
    await expect(menu.getByRole("button", { name: "Agregar colina" })).toBeVisible();
    await expect(page.locator(".tip")).toHaveCount(0);
  });

  test("Tren y pasajeros no repite cuántos van por carro", async ({ page }) => {
    await openWorkshop(page);
    await page.getByRole("button", { name: /Tren y pasajeros/ }).click();

    await expect(page.getByRole("complementary", { name: "Tren y pasajeros" })).not.toContainText("Cada carro lleva");
  });

  test("el selector de un eje solo tiene tooltip si su valor no entra", async ({ page }) => {
    await openWorkshop(page);
    const trigger = page.getByRole("button", { name: /^Eje Y:/ });
    await trigger.hover();

    const cut = await trigger.locator(".value").evaluate(value => value.scrollWidth > value.clientWidth);
    if (cut) await expect(trigger).toHaveAttribute("title", /^Eje Y: /);
    else expect(await trigger.getAttribute("title")).toBeNull();
  });

  test("la física de frenos, contacto y pasajeros va en tooltips y en la Guía, no en notas fijas", async ({ page }) => {
    await openWorkshop(page);

    await selectBraking(page);
    const braking = page.getByRole("complementary", { name: "Frenado" });
    await expect(braking.locator(".explain")).toHaveCount(0);
    await expect(braking.getByRole("radio", { name: "Frenos en la recta final" })).toHaveAttribute("title", /ritmo constante/);

    await page.getByRole("button", { name: "Reglas", exact: true }).click();
    const contact = page.getByRole("complementary", { name: "Reglas y precisión" }).getByRole("radiogroup", { name: "Contacto con la vía" });
    const wheels = contact.getByRole("radio", { name: "Con ruedas anti-levantamiento" });
    await expect(wheels).toHaveAttribute("title", /fuerza g mínima/);
    expect(await wheels.getAttribute("title")).not.toContain("_");

    await page.getByRole("button", { name: /Tren y pasajeros/ }).click();
    const passengers = page.getByRole("complementary", { name: "Tren y pasajeros" });
    await expect(passengers).not.toContainText("Solo la masa");
    await expect(passengers).not.toContainText("propia fuerza g");
  });

  test("las fórmulas de las condiciones y los criterios de la Guía se leen sin guiones bajos", async ({ page }) => {
    await openWorkshop(page);
    await verdict(page).click();
    const checks = page.getByRole("complementary", { name: "Dictamen" }).locator(".checks");
    await checks.getByText(/Condiciones de diseño/).click();
    await expect(checks.locator("li").first()).toBeVisible();
    expect(await checks.innerText()).not.toContain("_");

    await openHelp(page, "Guía");
    await page.getByRole("tab", { name: "Criterios" }).click();
    const guide = page.getByRole("dialog", { name: /Guía/ });
    await expect(guide.getByText("Contacto con la vía")).toBeVisible();
    expect(await guide.locator(".criteria").innerText()).not.toContain("_");
    await page.keyboard.press("Escape");

    // La ayuda (i) del radio del loop habla de h_L: se lee con subíndice real.
    const top = await center(handle(page, /Cima del loop/));
    await page.mouse.click(top.x + 14, top.y + 4);
    const loop = page.getByRole("complementary", { name: "Loop" });
    await loop.getByRole("button", { name: "Qué es: Radio en la cima" }).click();
    const help = loop.locator(".help").filter({ hasText: /loop es circular/ });
    await expect(help.locator("sub").first()).toHaveText("L");
    expect(await help.innerText()).not.toContain("_");
  });

  test("en Mac, los tooltips de Deshacer y Rehacer dicen ⌘, como el diálogo de atajos", async ({ page }) => {
    await page.addInitScript(() => Object.defineProperty(navigator, "platform", { get: () => "MacIntel" }));
    await openWorkshop(page);

    await expect(page.getByRole("button", { name: "Deshacer", exact: true }).first()).toHaveAttribute("title", "Deshacer (⌘ + Z)");
    await expect(page.getByRole("button", { name: "Rehacer", exact: true })).toHaveAttribute("title", "Rehacer (⌘ + Shift + Z)");
  });

  test("las opciones del objetivo del optimizador dicen al pasar el puntero hacia dónde se busca", async ({ page }) => {
    await openWorkshop(page);
    await verdict(page).click();
    await page.getByRole("complementary", { name: "Dictamen" }).getByRole("button", { name: "Optimizar el diseño" }).click();
    const objective = page.getByRole("complementary", { name: "Optimizar" }).getByRole("radiogroup", { name: "Objetivo de la optimización" });

    await expect(objective.getByRole("radio", { name: /Menor altura H/ })).toHaveAttribute("title", "Menor altura H (menos energía)");
    await expect(objective.getByRole("radio", { name: /Mayor margen/ })).toHaveAttribute("title", "Mayor margen frente a los límites");
  });

  test("el dictamen muestra el instante del incumplimiento con un decimal, como la reproducción", async ({ page }) => {
    await openWorkshop(page);
    await chooseInPicker(page, /Loop circular/);
    await verdict(page).click();
    const issues = page.getByRole("complementary", { name: "Dictamen" }).getByRole("list", { name: "Incumplimientos" });

    await expect(issues.locator("small").first()).toHaveText(/t = \d+,\d s/);
    await expect(issues.locator("small").first()).not.toHaveText(/t = \d+,\d\d/);
  });

  test("la manija del radio de la cresta se lee sin decimales, como su campo (paso 1 m)", async ({ page }) => {
    await openWorkshop(page);
    await page.getByRole("button", { name: /^Cresta de la colina/ }).click();

    // La manija sobre la pista (el slider del panel se llama igual).
    const radius = page.locator('[role="slider"][aria-valuetext^="Radio de la cresta:"]');
    await expect(radius).toHaveAttribute("aria-valuetext", /^Radio de la cresta: \d+ m$/);
  });

  test("los rangos de los valores del optimizador usan los decimales de cada campo", async ({ page }) => {
    await openWorkshop(page);
    await verdict(page).click();
    await page.getByRole("complementary", { name: "Dictamen" }).getByRole("button", { name: "Optimizar el diseño" }).click();
    const panel = page.getByRole("complementary", { name: "Optimizar" });

    // d_f se edita de a 1 m (sin decimales) y H de a 0,5 m (uno).
    await expect(panel.getByRole("button", { name: "Zona de frenado" })).toHaveAttribute("title", /^Zona de frenado: de \d+ a \d+ m$/);
    await expect(panel.getByRole("button", { name: "Altura inicial" })).toHaveAttribute("title", /^Altura inicial: de \d+,\d a \d+,\d m$/);
  });

  test("la masa de un asiento se lee como en su campo", async ({ page }) => {
    await openWorkshop(page);
    await page.getByRole("button", { name: /Tren y pasajeros/ }).click();
    const panel = page.getByRole("complementary", { name: "Tren y pasajeros" });
    const mass = panel.getByRole("textbox", { name: "Masa de Ana" });

    await mass.fill("72,25");
    await mass.press("Enter");

    await expect(mass).toHaveValue("72,25");
    await expect(panel.locator(".seat.active small")).toHaveText("72,25 kg");
  });

  test("optimizar la altura del anexo: muestra el resultado verificado y qué lo limita, se aplica y se deshace desde el aviso", async ({ page }) => {
    await openWorkshop(page);
    const heightOfA = async () => Number(await handle(page, /Cima de la subida A/).getAttribute("aria-valuenow"));
    const before = await heightOfA();

    await verdict(page).click();
    await page.getByRole("complementary", { name: "Dictamen" }).getByRole("button", { name: "Optimizar el diseño" }).click();
    const panel = page.getByRole("complementary", { name: "Optimizar" });
    await panel.getByRole("radio", { name: /Menor altura H/ }).click();
    await expect(panel.getByRole("button", { name: "Altura inicial" })).toHaveAttribute("aria-pressed", "true");
    await panel.getByRole("button", { name: "Buscar una mejora" }).click();

    await expect(panel.getByText(/Verificado con la simulación completa/)).toBeVisible({ timeout: 60_000 });
    await expect(panel.getByText(/Qué limita la mejora/)).toBeVisible();
    // La fila «H» ya dice antes → después: el resultado solo dice cuánto mejoró.
    await expect(panel.getByText(/^Menor altura H/)).toHaveCount(0);
    await expect(panel.getByText(/^\d+,\d % mejor$/)).toBeVisible();

    // El resultado es una tarjeta: el puntero la muestra sobre la pista y el clic la aplica.
    await expect(panel.getByRole("button", { name: "Aplicar" })).toHaveCount(0);
    await expect(panel.getByRole("button", { name: "Descartar" })).toHaveCount(0);
    const card = panel.getByRole("region", { name: "Resultado de la optimización" }).getByRole("button");
    await card.hover();
    await expect(card).toHaveAttribute("data-previewing", "true");
    await page.mouse.move(5, 500);
    await expect(card).toHaveAttribute("data-previewing", "false");
    await card.click();
    await expect.poll(heightOfA).toBeLessThan(before);
    await expect(verdict(page)).toContainText("Aprobado");
    const toast = notice(page, "Optimización aplicada");
    await expect(toast).toBeVisible();
    await expect(panel.getByText("Aplicado. Ctrl+Z lo deshace.")).toHaveCount(0);

    await toast.getByRole("button", { name: "Deshacer" }).click();
    await expect.poll(heightOfA).toBe(before);
    await expect(toast).toHaveCount(0);

    // De vuelta en el diseño optimizado, con el panel abierto, su resultado se ve otra vez.
    await expect(panel.getByRole("button", { name: "Ya optimizado con estos valores" })).toBeDisabled();
    await expect(panel.getByText(/Verificado con la simulación completa/)).toBeVisible();
  });

  test("cerrar Optimizar en plena búsqueda y volver: el resultado está y el botón dice «Ya optimizado con estos valores»", async ({ page }) => {
    await openWorkshop(page);
    await verdict(page).click();
    const optimize = page.getByRole("complementary", { name: "Dictamen" }).getByRole("button", { name: "Optimizar el diseño" });
    await optimize.click();
    const panel = page.getByRole("complementary", { name: "Optimizar" });
    await panel.getByRole("radio", { name: /Menor altura H/ }).click();
    await panel.getByRole("button", { name: "Buscar una mejora" }).click();
    await expect(panel.getByRole("button", { name: "Detener" })).toBeVisible();
    await panel.getByRole("button", { name: "Cerrar panel" }).click();
    await expect(panel).toHaveCount(0);

    // La búsqueda siguió en el Worker: al volver, con las mismas entradas, el resultado está.
    await verdict(page).click();
    await optimize.click();
    await expect(panel.getByRole("radio", { name: /Menor altura H/ })).toBeChecked();
    await expect(panel.getByText(/Verificado con la simulación completa/)).toBeVisible({ timeout: 60_000 });
    const done = panel.getByRole("button", { name: "Ya optimizado con estos valores" });
    await expect(done).toBeDisabled();

    // Otras entradas: el resultado no es de ellas y se puede buscar.
    await panel.getByRole("radio", { name: /Menor largo/ }).click();
    await expect(panel.getByText(/Verificado con la simulación completa/)).toHaveCount(0);
    await expect(panel.getByRole("button", { name: "Buscar una mejora" })).toBeEnabled();
  });

  test("con valores elegidos a mano, aplicar y deshacer recupera los valores y lo ya optimizado", async ({ page }) => {
    await openWorkshop(page);
    await verdict(page).click();
    await page.getByRole("complementary", { name: "Dictamen" }).getByRole("button", { name: "Optimizar el diseño" }).click();
    const panel = page.getByRole("complementary", { name: "Optimizar" });
    await panel.getByRole("radio", { name: /Menor altura H/ }).click();
    const extra = panel.getByRole("button", { name: "Zona de frenado" });
    await expect(extra).toHaveAttribute("aria-pressed", "false");
    await extra.click();
    await panel.getByRole("button", { name: "Buscar una mejora" }).click();
    await expect(panel.getByText(/Verificado con la simulación completa/)).toBeVisible({ timeout: 60_000 });

    await panel.getByRole("region", { name: "Resultado de la optimización" }).getByRole("button").click();
    const toast = notice(page, "Optimización aplicada");
    await expect(toast).toBeVisible();
    await toast.getByRole("button", { name: "Deshacer" }).click();

    await expect(extra).toHaveAttribute("aria-pressed", "true");
    await expect(panel.getByRole("button", { name: "Ya optimizado con estos valores" })).toBeDisabled();
    await expect(panel.getByText(/Verificado con la simulación completa/)).toBeVisible();
  });

  test("en el teléfono, sin hoja, el zoom, «Seguir al tren» y el (?) van en columna debajo de «Vista»; desde 701 px, en fila abajo (retoques)", async ({ page }) => {
    const boxes = async () => {
      const [view, zoom, help, pill] = await Promise.all(
        [
          page.getByRole("button", { name: "Vista", exact: true }),
          page.getByRole("toolbar", { name: "Cámara" }),
          page.getByRole("button", { name: "Ayuda", exact: true }),
          page.getByRole("toolbar", { name: "Reproducción del recorrido" })
        ].map(item => item.boundingBox())
      );
      if (!view || !zoom || !help || !pill) throw new Error("Sin cajas");
      return { view, zoom, help, pill };
    };
    const middle = (box: { x: number; width: number }) => box.x + box.width / 2;
    const zoom = page.getByRole("toolbar", { name: "Cámara" });
    await page.setViewportSize({ width: 390, height: 844 });
    await openWorkshop(page);

    const phone = await boxes();
    await expect(zoom).toHaveAttribute("aria-orientation", "vertical");
    expect(phone.zoom.height).toBeGreaterThan(phone.zoom.width);
    expect(Math.abs(middle(phone.zoom) - middle(phone.view))).toBeLessThanOrEqual(1);
    expect(Math.abs(middle(phone.help) - middle(phone.view))).toBeLessThanOrEqual(1);
    expect(phone.zoom.y - (phone.view.y + phone.view.height)).toBeGreaterThanOrEqual(8);
    expect(phone.help.y - (phone.zoom.y + phone.zoom.height)).toBeGreaterThanOrEqual(8);
    expect(boxesCross(phone.help, phone.pill)).toBe(false);

    await page.setViewportSize({ width: 701, height: 900 });
    await expect(zoom).not.toHaveAttribute("aria-orientation", "vertical");
    const wide = await boxes();
    expect(wide.zoom.width).toBeGreaterThan(wide.zoom.height);
    expect(wide.zoom.y).toBeGreaterThan(wide.view.y + 200);
    expect(wide.help.x).toBeGreaterThan(wide.zoom.x + wide.zoom.width);
  });

  test("en el teléfono con poco lienzo (gráficas abiertas), el zoom y el (?) vuelven a la fila y no pisan la reproducción (revisión de los retoques)", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 548 });
    await openWorkshop(page);
    await page.getByRole("button", { name: "Gráficas", exact: true }).click();
    const stage = page.locator(".stage");
    await expect.poll(async () => (await stage.boundingBox())?.height ?? 999).toBeLessThan(COLUMN_MIN_STAGE_PX);

    const zoom = page.getByRole("toolbar", { name: "Cámara" });
    await expect(zoom).not.toHaveAttribute("aria-orientation", "vertical");
    const pill = await page.getByRole("toolbar", { name: "Reproducción del recorrido" }).boundingBox();
    expect(boxesCross(await zoom.boundingBox(), pill)).toBe(false);
    expect(boxesCross(await page.getByRole("button", { name: "Ayuda", exact: true }).boundingBox(), pill)).toBe(false);
  });

  test("en el teléfono, con la columna, la reproducción baja hasta 12 px del borde (revisión de los retoques)", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await openWorkshop(page);
    await expect(page.getByRole("toolbar", { name: "Cámara" })).toHaveAttribute("aria-orientation", "vertical");

    const pill = await page.getByRole("toolbar", { name: "Reproducción del recorrido" }).boundingBox();
    const stage = await page.locator(".stage").boundingBox();
    if (!pill || !stage) throw new Error("Sin cajas");
    expect(Math.abs(stage.y + stage.height - (pill.y + pill.height) - CANVAS_INSET_PX)).toBeLessThanOrEqual(2);
  });

  test("en el teléfono, con una hoja abierta, el (?), el zoom y la reproducción quedan por encima de ella", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await openWorkshop(page);
    await verdict(page).click();
    const sheet = page.getByRole("complementary", { name: "Dictamen" });
    await expect(sheet).toBeVisible();
    const help = page.getByRole("button", { name: "Ayuda", exact: true });

    await expect
      .poll(async () => {
        const top = (await sheet.boundingBox())?.y ?? 0;
        const boxes = await Promise.all([help, page.getByRole("button", { name: /Acercar/ }), page.getByRole("button", { name: /Reproducir/ }).first()].map(item => item.boundingBox()));
        return boxes.every(box => !!box && box.y + box.height <= top);
      })
      .toBe(true);
    await help.click();
    await expect(page.getByRole("menuitem", { name: /Recorrido guiado/ })).toBeVisible();

    await sheet.getByRole("button", { name: "Cerrar panel" }).click();
    // Sin hoja, el zoom y el (?) vuelven a la columna debajo de «Vista» (retoques).
    await expect(page.getByRole("toolbar", { name: "Cámara" })).toHaveAttribute("aria-orientation", "vertical");
    const view = await page.getByRole("button", { name: "Vista", exact: true }).boundingBox();
    await expect.poll(async () => (await help.boundingBox())?.y ?? 0).toBeGreaterThan((view?.y ?? 0) + (view?.height ?? 0));
    await expect.poll(async () => (await help.boundingBox())?.y ?? 900).toBeLessThan(400);
  });

  test("en el teléfono, la hoja de pasajeros deja la pista encuadrada por encima y al cerrarla vuelve la vista completa", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await openWorkshop(page);
    const a = page.getByRole("slider", { name: /Cima de la subida A/ });
    const before = (await center(a)).y;

    await page.getByRole("button", { name: /Tren y pasajeros/ }).click();
    const sheet = page.getByRole("complementary", { name: "Tren y pasajeros" });
    await expect(sheet).toBeVisible();
    await expect.poll(async () => (await center(a)).y < ((await sheet.boundingBox())?.y ?? 0)).toBe(true);

    await sheet.getByRole("button", { name: "Cerrar panel" }).click();
    await expect.poll(async () => Math.abs((await center(a)).y - before)).toBeLessThan(2);
  });

  test("en el teléfono, el aviso del optimizador queda por encima de la hoja", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await openWorkshop(page);
    await verdict(page).click();
    await page.getByRole("complementary", { name: "Dictamen" }).getByRole("button", { name: "Optimizar el diseño" }).click();
    const panel = page.getByRole("complementary", { name: "Optimizar" });
    await panel.getByRole("radio", { name: /Menor altura H/ }).click();
    await panel.getByRole("button", { name: "Buscar una mejora" }).click();
    await expect(panel.getByText(/Verificado con la simulación completa/)).toBeVisible({ timeout: 60_000 });
    await panel.getByRole("region", { name: "Resultado de la optimización" }).getByRole("button").click();

    const toast = notice(page, "Optimización aplicada");
    await expect(toast).toBeVisible();
    const box = await toast.boundingBox();
    const sheet = await panel.boundingBox();
    if (!box || !sheet) throw new Error("Sin caja");
    expect(box.y + box.height).toBeLessThanOrEqual(sheet.y);
  });

  test("quitar la subida desde «Salida» deja A sin cadena y un Ctrl+Z la devuelve", async ({ page }) => {
    await openWorkshop(page);
    const a = await center(page.getByRole("slider", { name: /Cima de la subida A/ }));
    const b = await center(page.getByRole("button", { name: /^Punto 2:/ }));
    await page.mouse.click(a.x + (b.x - a.x) * 0.3, a.y + (b.y - a.y) * 0.3);
    const panel = page.getByRole("complementary", { name: "Salida" });
    await expect(panel).toBeVisible();
    await expect(panel.getByRole("status").filter({ hasText: /kW/ })).toBeVisible();

    await panel.getByRole("radio", { name: "Sin subida (lanzada)" }).click();
    // El selector ya dice que no hay subida: no hay lectura del motor.
    await expect(panel.getByRole("radio", { name: "Sin subida (lanzada)" })).toHaveAttribute("aria-checked", "true");
    await expect(panel.getByRole("status").filter({ hasText: /kW/ })).toHaveCount(0);
    await expect(verdict(page)).toContainText(/Aprobado|Rechazado/);

    // Deshacer no cierra «Salida»: la subida vuelve con su motor.
    await page.keyboard.press("Control+z");
    await expect(panel.getByRole("status").filter({ hasText: /kW/ })).toBeVisible();
  });

  test("Personalizado: arrastrar un punto sobre la pista vuelve a auditar y un Ctrl+Z lo deshace", async ({ page }) => {
    await openWorkshop(page);
    await chooseInPicker(page, /^Personalizado Hasta/);

    // Se edita sobre la pista, sin abrir un editor aparte.
    await expect(page.getByRole("dialog")).toHaveCount(0);
    const point = page.getByRole("button", { name: /^Punto 3:/ });
    await expect(point).toHaveAccessibleName(/altura 7,0 m/);
    const from = await center(point);
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(from.x, from.y - 30, { steps: 6 });
    await page.mouse.up();

    await expect(point).not.toHaveAccessibleName(/altura 7,0 m/);
    await expect(verdict(page)).toContainText(/Aprobado|Rechazado/);
    await page.keyboard.press("Control+z");
    await expect(point).toHaveAccessibleName(/altura 7,0 m/);
  });

  test("Personalizado: deshacer un borrado no deja elegido otro punto en su lugar", async ({ page }) => {
    await openWorkshop(page);
    await chooseInPicker(page, /^Personalizado Hasta/);
    const points = page.getByRole("button", { name: /^Punto \d+:/ });

    await page.getByRole("button", { name: /^Punto 2:/ }).click();
    await page.getByRole("button", { name: "Borrar punto" }).click();
    await expect(points).toHaveCount(2);
    await page.getByRole("button", { name: /^Punto 2:/ }).click();
    await expect(page.getByRole("toolbar", { name: "Punto 2" })).toBeVisible();

    await page.keyboard.press("Control+z");
    await expect(points).toHaveCount(3);
    await expect(page.getByRole("toolbar", { name: /^Punto/ })).toHaveCount(0);
    await expect(page.getByRole("complementary", { name: /Punto/ })).toHaveCount(0);
  });

  /** Arrastra el centro de `target` (dx, dy) px con el mouse y lo suelta. */
  async function dragBy(page: Page, target: Locator, dx: number, dy: number) {
    const from = await center(target);
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(from.x + dx, from.y + dy, { steps: 8 });
    await page.mouse.up();
  }

  test("Personalizado: arrastrar un punto no abre su menú ni su panel; un clic sí (retoques)", async ({ page }) => {
    await openWorkshop(page);
    await chooseInPicker(page, /^Personalizado Hasta/);
    const point = page.getByRole("button", { name: /^Punto 3:/ });

    await dragBy(page, point, 0, -40);

    await expect(page.getByRole("toolbar", { name: /^Punto/ })).toHaveCount(0);
    await expect(page.getByRole("complementary", { name: /Punto/ })).toHaveCount(0);
    await point.click();
    await expect(page.getByRole("toolbar", { name: "Punto 3" })).toBeVisible();
  });

  test("arrastrar la cima A no abre el panel de la salida; un clic sí (retoques)", async ({ page }) => {
    await openWorkshop(page);
    const top = handle(page, /^Cima de la subida A/);
    const before = Number(await top.getAttribute("aria-valuenow"));
    await expect(page.getByRole("complementary")).toHaveCount(0);

    await dragBy(page, top, 0, -30);

    await expect(top).not.toHaveAttribute("aria-valuenow", String(before));
    await expect(page.getByRole("complementary")).toHaveCount(0);
    await top.click();
    await expect(page.getByRole("complementary")).toHaveCount(1);
  });

  test("Personalizado: arrastrar el punto ya elegido no vuelve a abrir su menú; el panel sigue (retoques)", async ({ page }) => {
    await openWorkshop(page);
    await chooseInPicker(page, /^Personalizado Hasta/);
    const point = page.getByRole("button", { name: /^Punto 3:/ });
    await point.click();
    await expect(page.getByRole("toolbar", { name: "Punto 3" })).toBeVisible();

    await dragBy(page, point, 0, -40);

    await page.waitForTimeout(200);
    await expect(page.getByRole("toolbar", { name: /^Punto/ })).toHaveCount(0);
    await expect(page.getByRole("complementary", { name: "Punto 3" })).toBeVisible();
    await point.click();
    await expect(page.getByRole("toolbar", { name: "Punto 3" })).toBeVisible();
  });

  test("Personalizado: un clic en el cielo suelta el punto elegido", async ({ page }) => {
    await openWorkshop(page);
    await chooseInPicker(page, /^Personalizado Hasta/);
    await page.getByRole("button", { name: /^Punto 3:/ }).click();
    await expect(page.getByRole("toolbar", { name: "Punto 3" })).toBeVisible();

    const box = await page.locator(".stage canvas").boundingBox();
    if (!box) throw new Error("Lienzo sin caja");
    // Cielo de verdad: arriba a la izquierda, lejos del menú del punto (que en un lienzo bajo puede ir arriba).
    const sky = { x: box.x + 40, y: box.y + 40 };
    expect(await page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.tagName, sky)).toBe("CANVAS");
    await page.mouse.click(sky.x, sky.y);

    await expect(page.getByRole("toolbar", { name: /^Punto/ })).toHaveCount(0);
    await expect(page.getByRole("complementary", { name: /Punto/ })).toHaveCount(0);
  });

  test("Personalizado: un punto que no se puede agregar avisa (también en el teléfono) y el aviso se va al editar", async ({ page }) => {
    await openWorkshop(page);
    await chooseInPicker(page, /^Personalizado Hasta/);

    // Punto 4 en x = 120 m, el final en 160 m y su manija E en 168 m: a 1 m del final, lejos de toda manija,
    // aparece «Está demasiado cerca de otro elemento».
    const point = await center(page.getByRole("button", { name: /^Punto 4:/ }));
    const e = await center(brakeEntry(page));
    const pxPerMeter = (e.x - point.x) / (168 - 120);
    await page.mouse.dblclick(e.x - 9 * pxPerMeter, e.y);
    // El mismo aviso que los demás errores (retoques), en la región «Avisos».
    const warning = toneNotice(page, "error", "No se pudo agregar el punto");
    await expect(warning).toContainText("demasiado cerca");
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(warning).toBeVisible();

    await page.getByRole("button", { name: /^Punto 3:/ }).focus();
    await page.keyboard.press("ArrowUp");
    await expect(warning).toHaveCount(0);
  });

  test("Personalizado: las manijas del loop responden al teclado", async ({ page }) => {
    await openWorkshop(page);
    await chooseInPicker(page, /^Personalizado Hasta/);
    await page.getByRole("button", { name: /^Punto 3:/ }).click();
    await page.getByRole("button", { name: "Agregar loop" }).click();

    const top = handle(page, /Cima del loop/);
    const radius = handle(page, /Radio en la cima del loop/);
    const height = Number(await top.getAttribute("aria-valuenow"));
    const topRadius = Number(await radius.getAttribute("aria-valuenow"));

    await top.focus();
    await page.keyboard.press("ArrowUp");
    await expect(top).toHaveAttribute("aria-valuenow", String(height + 0.5));
    await radius.focus();
    await page.keyboard.press("ArrowDown");
    await expect(radius).toHaveAttribute("aria-valuenow", String(topRadius - 0.25));
  });

  test("Personalizado: «Agregar punto» de la mini barra agrega uno a mitad de camino y lo elige", async ({ page }) => {
    await openWorkshop(page);
    await chooseInPicker(page, /^Personalizado Hasta/);
    const points = page.getByRole("button", { name: /^Punto \d+:/ });

    await page.getByRole("button", { name: /^Punto 2:/ }).click();
    await page.getByRole("button", { name: "Agregar punto" }).click();

    await expect(points).toHaveCount(4);
    await expect(page.getByRole("toolbar", { name: "Punto 3" })).toBeVisible();
  });

  test("Personalizado: el panel del punto no deja valores viejos ni quita el loop con h_L = 0", async ({ page }) => {
    await openWorkshop(page);
    await chooseInPicker(page, /^Personalizado Hasta/);
    await page.getByRole("button", { name: /^Punto 3:/ }).click();
    const panel = page.getByRole("complementary", { name: "Punto 3" });

    // Un valor fuera de rango se recorta y el campo muestra el recortado, no lo escrito.
    const height = panel.getByRole("textbox", { name: "Altura", exact: true });
    await height.fill("9999");
    await height.press("Enter");
    await expect(height).not.toHaveValue("9999");
    await expect(panel.getByRole("status")).toBeVisible();

    // El motivo es de ese punto: al elegir otro desaparece.
    await page.getByRole("button", { name: /^Punto 2:/ }).click();
    await expect(page.getByRole("complementary", { name: "Punto 2" }).getByRole("status")).toHaveCount(0);

    // h_L = 0 no quita el loop: para eso está «Quitar loop».
    await page.getByRole("button", { name: /^Punto 3:/ }).click();
    await page.getByRole("button", { name: "Agregar loop" }).click();
    // Con loop, el panel del punto pasa a llamarse «Loop».
    const loopHeight = page.getByRole("complementary", { name: "Loop" }).getByRole("textbox", { name: /Altura del loop/ });
    await loopHeight.fill("0");
    await loopHeight.press("Enter");
    await expect(handle(page, /Cima del loop/)).toBeVisible();
    await expect(page.getByRole("complementary", { name: "Loop" }).getByRole("status")).toContainText("Quitar loop");
  });

  test("Personalizado: doble clic sobre la vía agrega un punto", async ({ page }) => {
    await openWorkshop(page);
    await chooseInPicker(page, /^Personalizado Hasta/);
    const points = page.getByRole("button", { name: /^Punto \d+:/ });
    await expect(points).toHaveCount(3);

    const last = await center(page.getByRole("button", { name: /^Punto 4:/ }));
    const e = await center(brakeEntry(page));
    await page.mouse.dblclick((last.x + e.x) / 2, last.y);

    await expect(points).toHaveCount(4);
  });

  test("Personalizado: la mini barra agrega un loop con sus manijas y borra el punto", async ({ page }) => {
    await openWorkshop(page);
    await chooseInPicker(page, /^Personalizado Hasta/);

    await page.getByRole("button", { name: /^Punto 3:/ }).click();
    await page.getByRole("button", { name: "Agregar loop" }).click();
    await expect(handle(page, /Cima del loop/)).toBeVisible();
    await expect(page.getByRole("button", { name: "Quitar loop" })).toBeVisible();

    await page.getByRole("button", { name: "Borrar punto" }).click();
    await expect(page.getByRole("button", { name: /^Punto \d+:/ })).toHaveCount(2);
    await expect(handle(page, /Cima del loop/)).toHaveCount(0);
  });

  test("Personalizado: un doble clic humano, con pausa entre clics, agrega el punto donde se hizo", async ({ page }) => {
    await openWorkshop(page);
    await chooseInPicker(page, /^Personalizado Hasta/);
    const last = await center(page.getByRole("button", { name: /^Punto 4:/ }));
    const e = await center(brakeEntry(page));
    const x = (last.x + e.x) / 2;

    await page.mouse.click(x, last.y);
    await page.waitForTimeout(120);
    await page.mouse.click(x, last.y, { clickCount: 2 });

    // Punto 4 está en x = 120 m y E en 168 m: el nuevo punto queda cerca de 144 m.
    await expect(page.getByRole("button", { name: /^Punto \d+:/ })).toHaveCount(4);
    await expect(page.getByRole("button", { name: /^Punto 5: x 14\d/ })).toBeVisible();
  });

  test("Personalizado: el motivo de un recorte queda junto al punto al soltar y se va con lo próximo que se haga (retoques)", async ({ page }) => {
    await openWorkshop(page);
    await chooseInPicker(page, /^Personalizado Hasta/);
    await page.getByRole("button", { name: /^Punto 2:/ }).click();
    await page.getByRole("button", { name: "Agregar loop" }).click();

    // El punto 3 se arrastra contra el loop del punto 2: se detiene y explica por qué.
    const from = await center(page.getByRole("button", { name: /^Punto 3:/ }));
    const to = await center(page.getByRole("button", { name: /^Punto 2:/ }));
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(to.x + 4, from.y, { steps: 10 });
    await page.mouse.up();

    const reason = page.locator(".elements").getByText(/necesita más espacio/i);
    await expect(reason).toBeVisible();
    await expect(page.getByRole("toolbar", { name: /^Punto/ })).toHaveCount(0);

    await page.keyboard.press("Shift");
    await expect(reason).toHaveCount(0);
  });

  test("Personalizado: el motivo de un recorte no tapa la mini barra y se borra al elegir otro punto", async ({ page }) => {
    await openWorkshop(page);
    await chooseInPicker(page, /^Personalizado Hasta/);
    await page.getByRole("button", { name: /^Punto 2:/ }).click();
    await page.getByRole("button", { name: "Agregar loop" }).click();

    // Con el teclado (el menú queda a la vista), el punto 3 se lleva contra el loop del punto 2: se detiene y explica por qué.
    const point = page.getByRole("button", { name: /^Punto 3:/ });
    await point.focus();
    for (let index = 0; index < 8; index++) await page.keyboard.press("Shift+ArrowLeft");

    const reason = page.getByRole("toolbar", { name: /^Punto 3/ }).locator("..").getByText(/necesita más espacio/i);
    await expect(reason).toBeVisible();
    const message = await reason.boundingBox();
    for (const name of [/loop$/, "Borrar punto"]) {
      const button = await page.getByRole("toolbar", { name: /^Punto 3/ }).getByRole("button", { name }).boundingBox();
      expect(button, `sin «${name}»`).not.toBeNull();
      const overlap = !!button && !!message &&
        message.x < button.x + button.width && button.x < message.x + message.width &&
        message.y < button.y + button.height && button.y < message.y + message.height;
      expect(overlap, `el motivo tapa «${name}»`).toBe(false);
    }

    await page.getByRole("button", { name: /^Punto 4:/ }).click();
    await expect(page.locator(".elements em")).toHaveCount(0);
  });

  test("Personalizado: al agregar un loop, la mini barra no tapa la manija de su cima", async ({ page }) => {
    await openWorkshop(page);
    await chooseInPicker(page, /^Personalizado Hasta/);
    await page.getByRole("button", { name: /^Punto 3:/ }).click();
    await page.getByRole("button", { name: "Agregar loop" }).click();

    const top = handle(page, /Cima del loop/);
    const toolbar = page.getByRole("toolbar", { name: "Punto 3" });
    await expect(top).toBeVisible();
    await expect(toolbar).toBeVisible();
    await page.waitForTimeout(300);
    const a = await top.boundingBox();
    const b = await toolbar.boundingBox();
    if (!a || !b) throw new Error("Sin caja");
    const overlaps = a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
    expect(overlaps, `cima ${JSON.stringify(a)} · barra ${JSON.stringify(b)}`).toBe(false);
  });

  for (const [device, width, height] of [["escritorio", 1440, 900], ["teléfono", 390, 844]] as const) {
    test(`Personalizado (${device}): con un loop recién agregado, la base, la cima y el radio se pueden tocar sin taparse`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await openWorkshop(page);
      await chooseInPicker(page, /^Personalizado Hasta/);
      await page.getByRole("button", { name: /^Punto 3:/ }).click();
      await page.getByRole("button", { name: "Agregar loop" }).click();
      await expect(handle(page, /Radio en la cima del loop/)).toBeVisible();
      await page.waitForTimeout(300);

      for (const target of [page.getByRole("button", { name: /^Punto 3:/ }), handle(page, /Cima del loop/), handle(page, /Radio en la cima del loop/)]) {
        const at = await center(target);
        const hit = await page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.getAttribute("aria-label") ?? "", at);
        expect(hit).toBe(await target.getAttribute("aria-label"));
      }
    });
  }

  test("Personalizado (teléfono): al apretar la cima de un loop chico, su manija no salta y sigue al puntero (pendiente 90)", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await openWorkshop(page);
    await chooseInPicker(page, /^Personalizado Hasta/);
    await page.getByRole("button", { name: /^Punto 3:/ }).click();
    await page.getByRole("button", { name: "Agregar loop" }).click();
    const top = handle(page, /Cima del loop/);
    await expect(top).toBeVisible();
    await page.waitForTimeout(300);
    const before = await center(top);

    await page.mouse.move(before.x, before.y);
    await page.mouse.down();
    const pressed = await center(top);
    await page.mouse.move(before.x, before.y - 10, { steps: 5 });
    const moved = await center(top);
    await page.mouse.up();

    expect(Math.abs(pressed.y - before.y), `antes ${before.y} · al apretar ${pressed.y}`).toBeLessThan(2);
    expect(Math.abs(moved.y - (before.y - 10)), `antes ${before.y} · movido ${moved.y}`).toBeLessThan(3);
  });

  for (const [device, width, height] of [["escritorio", 1440, 900], ["teléfono", 390, 844]] as const) {
    test(`el menú del punto es vertical y no tapa las manijas de los demás puntos (${device})`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await openWorkshop(page);
      // Con el lienzo de edición entero: con las gráficas y un panel abiertos a 900 px de alto no queda ningún
      // lugar libre y el menú va donde tapa menos (ver «en un lienzo bajo…» en toolbar-placement.test.js).
      if ((await chartsToggle(page).getAttribute("aria-expanded")) === "true") await chartsToggle(page).click();
      await chooseInPicker(page, /^Personalizado Hasta/);
      await page.getByRole("button", { name: /^Punto 2:/ }).click();
      await page.getByRole("button", { name: "Agregar loop" }).click();
      const menu = page.getByRole("toolbar", { name: "Punto 2" });
      await expect(menu).toHaveAttribute("aria-orientation", "vertical");
      await page.waitForTimeout(300);

      const box = await menu.boundingBox();
      if (!box) throw new Error("Sin menú");
      // Una columna: cada acción debajo de la anterior, alineadas a la izquierda.
      const first = await menu.getByRole("button", { name: "Agregar punto" }).boundingBox();
      const second = await menu.getByRole("button", { name: "Agregar colina" }).boundingBox();
      if (!first || !second) throw new Error("Sin acciones");
      expect(second.y).toBeGreaterThanOrEqual(first.y + first.height - 1);
      expect(Math.abs(second.x - first.x)).toBeLessThan(2);
      for (const name of [/^Punto 3:/, /^Punto 4:/, /^Cima de la subida A/, /^Inicio de la zona de frenado E/, /^Fin de la zona de frenado/]) {
        const target = name.source.startsWith("^Punto") ? page.getByRole("button", { name }) : handle(page, name);
        if (!(await target.isVisible())) continue;
        const at = await center(target);
        const inside = at.x > box.x && at.x < box.x + box.width && at.y > box.y && at.y < box.y + box.height;
        expect(inside, `el menú tapa ${name}`).toBe(false);
      }
      // En el teléfono, el menú va dentro de la hoja del panel (no flota sobre la pista).
      if (device === "teléfono") await expect(page.locator("aside.side").getByRole("toolbar", { name: "Punto 2" })).toBeVisible();
    });
  }

  test("con las gráficas abiertas y el lienzo bajo, el menú del punto no tapa A ni su flecha, que se dibujan donde empieza la vía", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await openWorkshop(page);
    await openCharts(page);
    await chooseInPicker(page, /^Personalizado Hasta/);
    await page.getByRole("button", { name: /^Punto 2:/ }).click();
    await page.getByRole("button", { name: "Agregar loop" }).click();
    const menu = page.getByRole("toolbar", { name: "Punto 2" });
    await expect(menu).toBeVisible();
    await page.waitForTimeout(300);

    const box = await menu.boundingBox();
    if (!box) throw new Error("Sin menú");
    const at = await center(handle(page, /^Cima de la subida A/));
    expect(at.x > box.x && at.x < box.x + box.width && at.y > box.y && at.y < box.y + box.height, "el menú tapa A").toBe(false);
  });

  test("Personalizado: en el teléfono la mini barra entra completa en el lienzo", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await openWorkshop(page);
    await chooseInPicker(page, /^Personalizado Hasta/);
    await page.getByRole("button", { name: /^Punto 2:/ }).click();

    const toolbar = await page.getByRole("toolbar", { name: /^Punto 2/ }).boundingBox();
    const stage = await page.locator(".stage").boundingBox();
    expect(toolbar && stage && toolbar.x >= stage.x && toolbar.x + toolbar.width <= stage.x + stage.width).toBe(true);
  });

  test("el informe en pantalla es una hoja con ficha, resumen, secciones numeradas y figuras de 1600 px", async ({ page }) => {
    await openWorkshop(page);
    await verdict(page).click();
    await page.getByRole("button", { name: "Ver informe de certificación" }).click();
    const report = page.getByRole("dialog", { name: /Informe de certificación/ });
    await expect(report).toBeVisible();

    await expect(report).toContainText("Emitido");
    await expect(report).toContainText("Elaborado con");
    await expect(report).toContainText("Coaster-Certifier — Grupo A, Física I (FUN-18), Universidad CENFOTEC");
    const headings = await report.getByRole("heading", { level: 3 }).allTextContents();
    expect(headings.filter(text => /^\d+\. /.test(text))).toEqual([
      "1. Resultado",
      "2. Gráficas",
      "3. Puntos de la pista",
      "4. Extremos del recorrido",
      "5. Frenado",
      "6. Tramos",
      "7. Condiciones de diseño",
      "8. Parámetros",
      "9. Método y supuestos"
    ]);
    await expect(report).not.toContainText("generado el");
    await expect(report).not.toContainText("Proyecto de Física I (FUN-18), Universidad CENFOTEC · Grupo A");

    const result = report.locator("section").filter({ hasText: "1. Resultado" }).locator("ul");
    await expect(result).toContainText("quedó detenido a");
    expect(await result.textContent()).not.toMatch(/\d\.\d/);

    const figures = report.locator("figure img");
    await expect(figures).toHaveCount(3);
    for (const width of await figures.evaluateAll(images => images.map(image => (image as HTMLImageElement).naturalWidth))) expect(width).toBe(1600);

    const download = report.getByRole("button", { name: "Descargar", exact: true });
    await expect(download.locator("svg")).toHaveCount(2);
    expect(await download.textContent()).not.toMatch(/[⤓🖨✕]/u);
  });

  test("el informe abierto ofrece solo sus propias descargas: sin «Descargar PDF», y «Descargar» con PDF, página web e imprimir (retoques)", async ({ page }) => {
    await openWorkshop(page);
    await verdict(page).click();
    await page.getByRole("button", { name: "Ver informe de certificación" }).click();
    const report = page.getByRole("dialog", { name: /Informe de certificación/ });
    await expect(report).toBeVisible();

    await expect(report.getByRole("button", { name: "Descargar PDF" })).toHaveCount(0);
    await report.getByRole("button", { name: "Descargar", exact: true }).click();

    await expect(page.getByRole("menu", { name: "Descargar" }).getByRole("menuitem")).toHaveText(["Informe (PDF)", "Informe como página web (HTML)", "Imprimir…"]);
  });

  test("cerrado, el informe no se vuelve a dibujar con cada cambio del diseño", async ({ page }) => {
    await page.addInitScript(() => {
      const original = HTMLCanvasElement.prototype.toDataURL;
      HTMLCanvasElement.prototype.toDataURL = function (...args: Parameters<HTMLCanvasElement["toDataURL"]>) {
        if (this.width === 1600) document.documentElement.dataset.reportRenders = String(Number(document.documentElement.dataset.reportRenders ?? "0") + 1);
        return original.apply(this, args);
      };
    });
    await openWorkshop(page);
    await verdict(page).click();
    await page.getByRole("button", { name: "Ver informe de certificación" }).click();
    const report = page.getByRole("dialog", { name: /Informe de certificación/ });
    await expect(report.locator("figure img")).toHaveCount(3);
    await page.keyboard.press("Escape");
    await expect(report).toBeHidden();
    const renders = () => page.evaluate(() => document.documentElement.dataset.reportRenders ?? "0");
    const before = await renders();

    await page.getByRole("button", { name: /2 pasajeros, 582 kg/ }).click();
    await setPassengerCount(page.getByRole("complementary", { name: "Tren y pasajeros" }), 3);
    await expect(page.getByRole("button", { name: /3 pasajeros, 646 kg/ })).toBeVisible();
    await expect(verdict(page)).toContainText(/Aprobado|Rechazado/);
    await page.waitForTimeout(1500);
    expect(await renders()).toBe(before);
  });

  test("lo que se descarga desde el informe abierto lleva la misma emisión que la hoja", async ({ page }) => {
    await page.clock.setFixedTime(new Date(2026, 11, 3, 9, 15));
    await openWorkshop(page);
    await verdict(page).click();
    await page.getByRole("button", { name: "Ver informe de certificación" }).click();
    const report = page.getByRole("dialog", { name: /Informe de certificación/ });
    await expect(report).toContainText("3 de diciembre de 2026, 09:15");

    await page.clock.setFixedTime(new Date(2026, 11, 3, 9, 22));
    const [download] = await Promise.all([page.waitForEvent("download"), downloadFromReport(page, report, "Informe (PDF)")]);
    expect(download.suggestedFilename()).toContain("2026-12-03-0915");
  });

  test("imprimir desde el menú del navegador con el informe abierto deja solo la hoja", async ({ page }) => {
    await openWorkshop(page);
    await verdict(page).click();
    await page.getByRole("button", { name: "Ver informe de certificación" }).click();
    const report = page.getByRole("dialog", { name: /Informe de certificación/ });
    await expect(report.locator("figure img")).toHaveCount(3);
    await page.emulateMedia({ media: "print" });
    // Al imprimir, el diálogo mismo queda oculto (solo se ve la hoja): por rol ya no se lo encuentra.
    const printed = page.locator("dialog.report-dialog");

    expect(await page.locator(".workshop").evaluate(element => getComputedStyle(element).visibility)).toBe("hidden");
    expect(await printed.locator("header").first().evaluate(element => getComputedStyle(element).visibility)).toBe("hidden");
    const sheet = printed.locator("article");
    expect(await sheet.evaluate(element => getComputedStyle(element).visibility)).toBe("visible");
    // La hoja entera, no lo que entra en la caja del diálogo.
    const body = await printed.evaluate(element => ({ overflow: getComputedStyle(element.querySelector(".body") ?? element).overflowY, maxHeight: getComputedStyle(element).maxHeight }));
    expect(body).toEqual({ overflow: "visible", maxHeight: "none" });
  });

  test("«Informe (PDF)» baja un PDF de varias páginas con el nombre del diseño", async ({ page }) => {
    await openWorkshop(page);
    await verdict(page).click();
    await page.getByRole("button", { name: "Ver informe de certificación" }).click();
    const report = page.getByRole("dialog", { name: /Informe de certificación/ });
    await expect(report.locator("figure img")).toHaveCount(3);

    const [download] = await Promise.all([page.waitForEvent("download"), downloadFromReport(page, report, "Informe (PDF)")]);
    expect(download.suggestedFilename()).toMatch(/^informe-trazado-del-anexo-\d{4}-\d{2}-\d{2}-\d{4}\.pdf$/);
    const bytes = await readDownload(download);
    expect(bytes.subarray(0, 5).toString("latin1")).toBe("%PDF-");
    expect(pdfPages(bytes)).toBeGreaterThanOrEqual(3);
  });

  test("«Imprimir…» imprime el documento del informe, no la ventana del taller", async ({ page }) => {
    await page.addInitScript(() => {
      window.print = () => {
        const key = window === window.top ? "workshopPrints" : "reportPrints";
        const body = window.top?.document.body;
        if (body) body.dataset[key] = String(Number(body.dataset[key] ?? "0") + 1);
      };
    });
    await openWorkshop(page);
    await verdict(page).click();
    await page.getByRole("button", { name: "Descargar", exact: true }).click();
    await page.getByRole("menuitem", { name: "Imprimir…" }).click();

    await expect(page.locator("body")).toHaveAttribute("data-report-prints", "1", { timeout: 15_000 });
    await expect(page.frameLocator("iframe[data-report-print]").getByRole("heading", { name: "1. Resultado" })).toHaveCount(1);
    expect(await page.locator("body").getAttribute("data-workshop-prints")).toBeNull();
  });

  test("«Todo (ZIP)» trae el informe, los datos, el dictamen y las ocho gráficas", async ({ page }) => {
    await openWorkshop(page);
    await verdict(page).click();
    await page.getByRole("button", { name: "Descargar", exact: true }).click();
    const [download] = await Promise.all([page.waitForEvent("download", { timeout: 30_000 }), page.getByRole("menuitem", { name: "Todo (ZIP)" }).click()]);
    expect(download.suggestedFilename()).toMatch(/^coaster-certifier-trazado-del-anexo-.*\.zip$/);

    const names = Object.keys(unzipSync(new Uint8Array(await readDownload(download))));
    for (const extension of [".pdf", ".html", ".csv", ".json"]) expect(names.filter(name => name.endsWith(extension)), extension).toHaveLength(1);
    expect(names.filter(name => /^graficas\/grafica-.*\.png$/.test(name))).toHaveLength(8);
  });

  test("en el teléfono la guía se abre desde el (?)", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await openWorkshop(page);

    await expect(page.getByRole("button", { name: "Ayuda", exact: true })).toBeVisible();
    await openHelp(page, "Guía");

    await expect(page.getByRole("dialog", { name: "Guía" })).toBeVisible();
  });

  test("la barra no tiene la Guía y el selector no manda a la guía", async ({ page }) => {
    await openWorkshop(page);

    await expect(page.locator("header").getByRole("button", { name: "Guía", exact: true })).toHaveCount(0);
    await page.getByRole("button", { name: /Trazado del anexo/ }).first().click();
    await expect(page.getByRole("dialog", { name: "Trazados y escenarios" }).getByRole("button", { name: /guía/i })).toHaveCount(0);
  });

  test("el botón (?) abre la Guía, el recorrido, los atajos y los créditos", async ({ page }) => {
    await openWorkshop(page);

    await page.getByRole("button", { name: "Ayuda", exact: true }).click();
    await expect(page.getByRole("menu", { name: "Ayuda" }).getByRole("menuitem")).toHaveText(["Guía", "Recorrido guiado", "Atajos de teclado", "Créditos"]);
    await page.keyboard.press("Escape");

    await openHelp(page, "Guía");
    await expect(page.getByRole("dialog", { name: "Guía" })).toBeVisible();
    await page.keyboard.press("Escape");

    await openHelp(page, "Recorrido guiado");
    await expect(page.getByRole("dialog", { name: "La pista" })).toContainText("Paso 1 de 10");
    await page.keyboard.press("Escape");

    await openHelp(page, "Atajos de teclado");
    const shortcuts = page.getByRole("dialog", { name: "Atajos de teclado" });
    await expect(shortcuts).toContainText("Deshacer");
    await expect(shortcuts).toContainText("Doble clic");
    await page.keyboard.press("Escape");

    await openHelp(page, "Créditos");
    await expect(page.getByRole("dialog", { name: "Créditos" })).toBeVisible();
  });

  test("la Guía: Modelo en tarjetas con el diagrama de fuerzas, sin el cartel del recorrido", async ({ page }) => {
    await openWorkshop(page);

    await openHelp(page, "Guía");
    const guide = page.getByRole("dialog", { name: "Guía" });
    await expect(guide).toBeVisible();
    await expect(guide).not.toContainText("¿Primera vez?");

    await guide.getByRole("tab", { name: "Modelo" }).click();
    await expect(guide.locator("article")).toHaveCount(9);
    const diagram = guide.getByRole("img", { name: /peso/ });
    await expect(diagram).toBeVisible();
    const name = (await diagram.getAttribute("aria-label")) ?? "";
    for (const force of ["peso", "normal", "rodadura", "aire"]) expect(name).toContain(force);
  });

  test("los créditos son un diálogo claro con integrantes y datos del curso, desde el menú y desde la Ayuda", async ({ page }) => {
    const expectCredits = async () => {
      const credits = page.getByRole("dialog", { name: "Créditos" });
      await expect(credits).toBeVisible();
      await expect(credits.getByRole("img", { name: "Coaster-Certifier" })).toBeVisible();
      await expect(credits).toContainText("Proyecto: Certificador de montaña rusa");
      const team = credits.getByRole("list", { name: /Integrantes/ }).getByRole("listitem");
      await expect(team).toHaveCount(3);
      await expect(team.first()).toContainText("AS");
      await expect(team.first()).toContainText("Alejandro Soto Víquez");
      const course = credits.locator("dl");
      await expect(course.locator("dt")).toHaveText(["Universidad", "Curso", "Período", "Docente"]);
      await expect(course).toContainText("Andrés Castro Núñez");
      const background = await credits.evaluate(element => getComputedStyle(element).backgroundColor);
      const surface = await credits.evaluate(element => {
        const probe = document.createElement("span");
        probe.style.color = "var(--surface)";
        document.body.append(probe);
        const color = getComputedStyle(probe).color;
        probe.remove();
        return color;
      });
      expect(background).toBe(surface);
      await page.keyboard.press("Escape");
      await expect(credits).toBeHidden();
    };

    await page.goto("/");
    await page.getByRole("button", { name: "Créditos" }).click();
    await expectCredits();

    await page.getByRole("button", { name: /Diseñar y certificar/ }).click();
    await expect(verdict(page)).toContainText(/Aprobado|Rechazado/, { timeout: 15_000 });
    await openHelp(page, "Créditos");
    await expectCredits();
  });

  test("en el teléfono, los créditos ocupan toda la pantalla, como los demás diálogos", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    await page.getByRole("button", { name: "Créditos" }).click();

    const box = await page.getByRole("dialog", { name: "Créditos" }).boundingBox();
    expect(box?.x).toBe(0);
    expect(box?.width).toBe(390);
  });

  test("la tarjeta del recorrido: Paso n de N, X para cerrar, puntos, Atrás y Siguiente, sin Saltar", async ({ page }) => {
    await openWorkshop(page);
    await openHelp(page, "Recorrido guiado");

    const first = page.getByRole("dialog", { name: "La pista" });
    await expect(first).toContainText("Paso 1 de 10");
    await expect(first.getByRole("button", { name: "Saltar" })).toHaveCount(0);
    await expect(first.locator(".dots i")).toHaveCount(10);
    await expect(first.getByRole("button", { name: "Atrás" })).toBeDisabled();
    await expect(first.getByRole("button", { name: "Siguiente" })).toBeFocused();

    await page.keyboard.press("ArrowRight");
    const second = page.getByRole("dialog", { name: "Editar" });
    await expect(second).toContainText("Paso 2 de 10");

    // El foco queda en la tarjeta: la X, Atrás y Siguiente, y vuelta a empezar.
    await expect(second.getByRole("button", { name: "Siguiente" })).toBeFocused();
    for (let press = 0; press < 3; press++) await page.keyboard.press("Tab");
    await expect(second.getByRole("button", { name: "Siguiente" })).toBeFocused();

    await page.keyboard.press("ArrowLeft");
    await expect(first).toContainText("Paso 1 de 10");
    await first.getByRole("button", { name: "Cerrar el recorrido" }).click();
    await expect(page.getByRole("dialog", { name: "La pista" })).toHaveCount(0);
  });

  test("con un lector de pantalla, el recorrido anuncia cada paso y deja el resto del taller inerte", async ({ page }) => {
    await openWorkshop(page);
    const workshop = page.locator("main.workshop");
    await expect(workshop).not.toHaveAttribute("inert");
    await openHelp(page, "Recorrido guiado");

    const live = page.locator('.tour [aria-live="polite"]');
    await expect(live).toHaveText(/Paso 1 de 10: La pista/);
    await expect(workshop).toHaveAttribute("inert");

    await page.keyboard.press("ArrowRight");
    await expect(live).toHaveText(/Paso 2 de 10: Editar/);

    await page.keyboard.press("Escape");
    await expect(workshop).not.toHaveAttribute("inert");
  });

  test("el recorrido arma la escena de cada paso", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await openWorkshop(page);
    await openHelp(page, "Recorrido guiado");
    const side = page.locator('[data-tour="side-panel"]');
    const tourStep = (title: string) => page.locator(".tour").getByRole("dialog", { name: title });
    const next = () => page.keyboard.press("ArrowRight");

    await expect(tourStep("La pista")).toBeVisible();
    await expect(side).toHaveCount(0);

    await next();
    await expect(tourStep("Editar")).toBeVisible();
    await expect(page.locator('[data-tour="element-menu"]')).toBeVisible();
    await expect(side).toBeVisible();

    await next();
    await expect(tourStep("Reproducir")).toBeVisible();
    await expect(side).toHaveCount(0);
    await expect(page.locator('[data-tour="element-menu"]')).toHaveCount(0);

    await next();
    await expect(tourStep("Vista")).toBeVisible();
    await expect(page.locator('[data-tour="view"]')).toBeVisible();
    // El botón «Vista» también tiene su hueco: así se ve dónde volver a abrirla.
    await expect
      .poll(async () => {
        const button = await page.getByRole("button", { name: "Vista", exact: true }).boundingBox();
        const rings = await page.locator(".tour .ring").evaluateAll(nodes => nodes.map(node => node.getBoundingClientRect().toJSON()));
        return !!button && rings.some(ring => ring.x <= button.x && ring.y <= button.y && ring.right >= button.x + button.width && ring.bottom >= button.y + button.height);
      })
      .toBe(true);

    await next();
    await expect(tourStep("Gráficas")).toBeVisible();
    await expect(chartsToggle(page)).toHaveAttribute("aria-expanded", "true");
    await expect(page.locator('[data-tour="view"]')).toBeHidden();

    for (const [title, panel] of [
      ["Dictamen y correcciones", "Dictamen"],
      ["Optimizar", "Optimizar"],
      ["Estimación", "Estimación"],
      ["Pasajeros y carros", "Tren y pasajeros"]
    ]) {
      await next();
      await expect(tourStep(title)).toBeVisible();
      await expect(page.getByRole("complementary", { name: panel })).toBeVisible();
    }

    await next();
    await expect(tourStep("Ayuda")).toBeVisible();
    await expect(side).toHaveCount(0);
    await expect
      .poll(async () => {
        const help = await page.getByRole("button", { name: "Ayuda", exact: true }).boundingBox();
        const ring = await page.locator(".tour .ring").first().boundingBox();
        return !!help && !!ring && ring.x <= help.x && ring.y <= help.y && ring.x + ring.width >= help.x + help.width && ring.y + ring.height >= help.y + help.height;
      })
      .toBe(true);
  });

  test("en el paso «Vista» del recorrido, las capas se prenden y apagan con el puntero", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await openWorkshop(page);
    await openHelp(page, "Recorrido guiado");
    for (let step = 0; step < 3; step++) await page.keyboard.press("ArrowRight");
    await expect(page.locator(".tour").getByRole("dialog", { name: "Vista" })).toBeVisible();
    const ribbon = page.locator('[data-tour="view"]').getByRole("switch", { name: "Franja de fuerza g" });
    const before = await ribbon.getAttribute("aria-checked");

    await ribbon.click();

    await expect(ribbon).toHaveAttribute("aria-checked", before === "true" ? "false" : "true");
  });

  for (const [device, width, height] of [["escritorio", 1440, 900], ["teléfono", 390, 844]] as const) {
    test(`los atajos de teclado tienen aire a los costados (${device})`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await openWorkshop(page);
      await openHelp(page, "Atajos de teclado");
      const dialog = page.getByRole("dialog", { name: "Atajos de teclado" });
      await expect(dialog).toBeVisible();

      const box = await dialog.boundingBox();
      const title = await dialog.getByRole("heading", { name: "Atajos de teclado" }).boundingBox();
      const key = await dialog.locator("kbd").first().boundingBox();
      const rights = await dialog.locator("td").evaluateAll(cells => cells.map(cell => cell.getBoundingClientRect().right - parseFloat(getComputedStyle(cell).paddingRight)));
      if (!box || !title || !key) throw new Error("Sin cajas");

      expect(Math.abs(key.x - title.x), `tecla ${key.x} · título ${title.x}`).toBeLessThanOrEqual(2);
      expect(box.x + box.width - Math.max(...rights)).toBeGreaterThanOrEqual(16);
    });
  }

  test("con movimiento reducido, el indicador de búsqueda de correcciones sigue girando", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await openWorkshop(page);
    await chooseInPicker(page, /Loop circular/);
    await expect(verdict(page)).toContainText(/Rechazado/);
    await page.getByRole("button", { name: /^Problema: Fuerza g demasiado alta/ }).click();
    const spinner = issuePanel(page).locator(".spinner");
    await expect(spinner).toBeVisible();

    const states = await spinner.evaluate(node => node.getAnimations({ subtree: true }).map(animation => animation.playState));

    expect(states).toContain("running");
  });

  test("con un problema abierto, el recorrido empieza con la escena limpia", async ({ page }) => {
    await openWorkshop(page);
    await chooseInPicker(page, /Loop circular/);
    await expect(verdict(page)).toContainText(/Rechazado: fuerza g demasiado alta/);
    await page.getByRole("button", { name: /^Problema: Fuerza g demasiado alta/ }).click();
    const card = fixCards(page).first();
    await expect(card).toBeVisible({ timeout: 30_000 });
    await card.hover();
    await expect(page.locator(".stage")).toHaveAttribute("data-ghost", "true");

    await openHelp(page, "Recorrido guiado");
    await expect(page.locator(".tour").getByRole("dialog", { name: "La pista" })).toBeVisible();
    await expect(issuePanel(page)).toHaveCount(0);
    await expect(page.locator(".stage")).not.toHaveAttribute("data-ghost", "true");

    await page.keyboard.press("Escape");
    await expect(page.locator(".tour")).toHaveCount(0);
    await expect(issuePanel(page)).toHaveCount(0);
    await expect(page.locator(".stage")).not.toHaveAttribute("data-ghost", "true");
  });

  test("ir y volver entre pasos rearma cada escena", async ({ page }) => {
    await openWorkshop(page);
    if ((await chartsToggle(page).getAttribute("aria-expanded")) === "true") await chartsToggle(page).click();
    await expect(chartsToggle(page)).toHaveAttribute("aria-expanded", "false");
    const view = page.locator('[data-tour="view"]');

    await openHelp(page, "Recorrido guiado");
    for (let press = 0; press < 3; press++) await page.keyboard.press("ArrowRight");
    await expect(page.locator(".tour").getByRole("dialog", { name: "Vista" })).toBeVisible();
    await expect(view).toBeVisible();
    await expect(chartsToggle(page)).toHaveAttribute("aria-expanded", "false");

    await page.keyboard.press("ArrowRight");
    await expect(chartsToggle(page)).toHaveAttribute("aria-expanded", "true");
    await expect(view).toBeHidden();

    await page.keyboard.press("ArrowLeft");
    await expect(view).toBeVisible();
    await expect(chartsToggle(page)).toHaveAttribute("aria-expanded", "false");
    await expect(page.locator('[data-tour="side-panel"]')).toHaveCount(0);
  });

  test("en el paso Vista, la Vista queda abierta aunque se haga clic en la tarjeta", async ({ page }) => {
    await openWorkshop(page);
    await openHelp(page, "Recorrido guiado");
    for (let press = 0; press < 3; press++) await page.keyboard.press("ArrowRight");
    const tourCard = page.locator(".tour").getByRole("dialog", { name: "Vista" });
    await expect(tourCard).toBeVisible();
    const view = page.locator('[data-tour="view"]');
    await expect(view).toBeVisible();

    await tourCard.locator("#tour-text").click();
    await page.keyboard.press("Tab");
    await page.waitForTimeout(200);
    await expect(view).toBeVisible();
    await expect(tourCard).toBeVisible();
  });

  test("al cerrar, el taller vuelve a como estaba", async ({ page }) => {
    await openWorkshop(page);
    await page.getByRole("button", { name: /Reglas/ }).click();
    const rules = page.getByRole("complementary", { name: "Reglas y precisión" });
    await expect(rules).toBeVisible();
    if ((await chartsToggle(page).getAttribute("aria-expanded")) === "true") await chartsToggle(page).click();
    const timeline = page.getByRole("slider", { name: "Línea de tiempo del recorrido" });
    await timeline.focus();
    await page.keyboard.press("PageUp");
    await page.keyboard.press("PageUp");
    for (let press = 0; press < 1; press++) await page.keyboard.press("ArrowRight");
    const time = page.locator(".pill .time");
    await expect(time).toHaveText(/^t = 11,0 \//);
    await page.getByRole("button", { name: "Acercar" }).click();
    await page.waitForTimeout(500);
    const a = page.getByRole("slider", { name: /Cima de la subida A/ });
    const before = await a.boundingBox();

    await openHelp(page, "Recorrido guiado");
    for (let press = 0; press < 5; press++) await page.keyboard.press("ArrowRight");
    await expect(page.locator(".tour").getByRole("dialog", { name: "Dictamen y correcciones" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.locator(".tour")).toHaveCount(0);

    await expect(rules).toBeVisible();
    await expect(chartsToggle(page)).toHaveAttribute("aria-expanded", "false");
    await expect(time).toHaveText(/^t = 11,0 \//);
    await expect(page.getByRole("button", { name: "Ayuda", exact: true })).toBeFocused();
    await expect
      .poll(async () => {
        const after = await a.boundingBox();
        return !!before && !!after && Math.abs(after.x - before.x) <= 1 && Math.abs(after.y - before.y) <= 1;
      })
      .toBe(true);
  });

  test("en el teléfono, cada paso con panel deja la tarjeta dentro de la pantalla y sin tapar la hoja", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await openWorkshop(page);
    await openHelp(page, "Recorrido guiado");
    for (let press = 0; press < 5; press++) await page.keyboard.press("ArrowRight");

    for (const title of ["Dictamen y correcciones", "Optimizar", "Estimación", "Pasajeros y carros"]) {
      const tourCard = page.locator(".tour").getByRole("dialog", { name: title });
      await expect(tourCard).toBeVisible();
      await page.waitForTimeout(700);
      const { card, sheet } = await page.evaluate(() => {
        const box = (selector: string) => {
          const rect = document.querySelector(selector)?.getBoundingClientRect();
          return rect ? { left: rect.left, top: rect.top, right: rect.right, bottom: rect.bottom } : null;
        };
        return { card: box(".tour .card"), sheet: box('[data-tour="side-panel"]') };
      });
      expect(card && sheet, title).toBeTruthy();
      if (!card || !sheet) return;
      expect(card.left, title).toBeGreaterThanOrEqual(0);
      expect(card.top, title).toBeGreaterThanOrEqual(0);
      expect(card.right, title).toBeLessThanOrEqual(390);
      expect(card.bottom, title).toBeLessThanOrEqual(sheet.top);
      if (title !== "Pasajeros y carros") await page.keyboard.press("ArrowRight");
    }
  });

  test("el (?) es redondo, del alto del zoom y separado de él", async ({ page }) => {
    await openWorkshop(page);

    const help = await page.getByRole("button", { name: "Ayuda", exact: true }).boundingBox();
    const zoom = await page.getByRole("toolbar", { name: "Cámara" }).boundingBox();

    expect(help && zoom).toBeTruthy();
    if (!help || !zoom) return;
    expect(Math.abs(help.height - zoom.height)).toBeLessThanOrEqual(1);
    expect(Math.abs(help.width - help.height)).toBeLessThanOrEqual(1);
    expect(help.x - (zoom.x + zoom.width)).toBeGreaterThanOrEqual(8);
  });

  test("Ayuda con el teclado", async ({ page }) => {
    await openWorkshop(page);
    const help = page.getByRole("button", { name: "Ayuda", exact: true });

    await help.focus();
    await page.keyboard.press("ArrowDown");
    await expect(page.getByRole("menuitem", { name: "Guía" })).toBeFocused();
    await page.keyboard.press("Escape");

    await expect(page.getByRole("menu", { name: "Ayuda" })).toBeHidden();
    await expect(help).toBeFocused();
  });

  test("una masa vacía no deja «NaN kg» y una fuera de rango queda marcada en su campo", async ({ page }) => {
    await openWorkshop(page);
    await page.getByRole("button", { name: /Tren y pasajeros/ }).click();
    const panel = page.getByRole("complementary", { name: "Tren y pasajeros" });
    const mass = panel.getByRole("textbox", { name: "Masa de Ana" });
    await expect(mass).toBeVisible();
    const before = await mass.inputValue();

    await mass.fill("");
    await mass.press("Enter");
    await expect(panel.getByRole("group", { name: "Pasajeros", exact: true })).not.toContainText("NaN");
    await expect(mass).toHaveValue(before);

    await mass.fill("500");
    await mass.press("Enter");
    await expect(mass).toHaveAttribute("aria-invalid", "true");
    // El mensaje llega con el siguiente commit de la sesión (≤ 120 ms).
    await expect(mass).toHaveAttribute("aria-describedby", /\S/);
    const describedBy = await mass.getAttribute("aria-describedby");
    await expect(page.locator(`#${describedBy}`)).toContainText("entre 20 y 150 kg");
  });

  test("si el editor de pasajeros no carga, el panel lo dice y permite reintentar", async ({ page }) => {
    await page.route(/PassengerEditor[^/]*\.js/, route => route.abort());
    await openWorkshop(page);

    await page.getByRole("button", { name: /Tren y pasajeros/ }).click();
    const panel = page.getByRole("complementary", { name: "Tren y pasajeros" });
    await expect(panel.getByText(/No se pudieron cargar/)).toBeVisible();

    await page.unroute(/PassengerEditor[^/]*\.js/);
    await panel.getByRole("button", { name: "Reintentar" }).click();
    await expect(panel.getByRole("textbox", { name: "Cantidad de pasajeros" })).toBeVisible();
  });

  test("si la manija desaparece en pleno arrastre (rehacer a «Bajada simple»), el gesto termina al soltar", async ({ page }) => {
    await openWorkshop(page);
    await chooseInPicker(page, /^Bajada simple ¿/);
    await expect(handle(page, /Cima del loop/)).toHaveCount(0);
    await page.keyboard.press("Control+z");
    const top = handle(page, /Cima del loop/);
    await expect(top).toBeVisible();

    // Arrastrar C y, sin soltar, rehacer: el loop (y su manija) desaparece.
    const from = await center(top);
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(from.x, from.y - 20, { steps: 4 });
    await page.keyboard.press("Control+Shift+z");
    await expect(top).toHaveCount(0);
    await page.mouse.up();

    // Ya sin gesto, la lectura vuelve a aparecer al pasar por la vía.
    await expect(verdict(page)).toContainText(/Aprobado|Rechazado/);
    await page.waitForTimeout(800);
    const e = await center(brakeEntry(page));
    await page.mouse.move(e.x - 60, e.y - 1);
    await expect(page.locator(".probe")).toHaveCount(1);
  });

  test("un arrastre con una pausa en el medio se deshace en un solo paso", async ({ page }) => {
    await openWorkshop(page);
    const from = await center(brakeEnd(page));

    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(from.x - 30, from.y, { steps: 4 });
    await page.waitForTimeout(900);
    await page.mouse.move(from.x - 70, from.y, { steps: 4 });
    await page.mouse.up();
    await expect(brakeEnd(page)).not.toHaveAttribute("aria-valuenow", "60");

    await page.keyboard.press("Control+z");
    await expect(brakeEnd(page)).toHaveAttribute("aria-valuenow", "60");
  });

  test("soltar una manija y volver a tomarla enseguida no mueve la pista bajo el cursor", async ({ page }) => {
    await openWorkshop(page);
    const f = brakeEnd(page);
    const first = await center(f);

    await page.mouse.move(first.x, first.y);
    await page.mouse.down();
    await page.mouse.move(first.x - 40, first.y, { steps: 4 });
    await page.mouse.up();
    // Al soltar, la cámara puede reencuadrarse (≈ 0,3 s). Se toma F apenas queda quieta: leer su
    // posición y hacer clic son dos acciones separadas, y con la cámara en movimiento el clic puede no caer en F.
    await expect.poll(async () => {
      const a = await center(f);
      await page.waitForTimeout(50);
      const b = await center(f);
      return Math.hypot(a.x - b.x, a.y - b.y);
    }).toBeLessThan(0.5);

    const grab = await center(f);
    await page.mouse.move(grab.x, grab.y);
    await page.mouse.down();
    await page.mouse.move(grab.x - 30, grab.y, { steps: 3 });
    await page.waitForTimeout(450);
    await page.mouse.move(grab.x - 32, grab.y);

    const now = await center(f);
    expect(Math.abs(now.x - (grab.x - 32))).toBeLessThan(8);
    await page.mouse.up();
  });

  test("escribir en una manija un valor fuera del límite explica el recorte y devuelve el foco", async ({ page }) => {
    await openWorkshop(page);
    // El valor escrito queda en las manijas globales (A, v₀, F); las del trazado tienen su panel.
    const f = brakeEnd(page);

    await f.focus();
    await page.keyboard.press("Enter");
    const input = page.getByRole("textbox", { name: /Fin de la zona de frenado.*escribí el valor/ });
    await input.fill("500");
    await input.press("Enter");

    await expect(f).toBeFocused();
    await expect(page.locator(".handles .label em")).toBeVisible();
  });

  test("Enter con el mismo valor (o uno ilegible) cierra la edición escrita de una manija y devuelve el foco", async ({ page }) => {
    await openWorkshop(page);
    const f = brakeEnd(page);
    const input = page.getByRole("textbox", { name: /Fin de la zona de frenado.*escribí el valor/ });

    await f.focus();
    await page.keyboard.press("Enter");
    await input.press("Enter");
    await expect(input).toHaveCount(0);
    await expect(f).toBeFocused();

    await page.keyboard.press("Enter");
    await input.fill("abc");
    await input.press("Enter");
    await expect(input).toHaveCount(0);
    await expect(f).toBeFocused();
  });

  test("un clic en un campo del panel con la edición escrita abierta deja el foco en ese campo", async ({ page }) => {
    await openWorkshop(page);
    await selectBraking(page);
    const f = brakeEnd(page);
    const field = page.locator("#field-brakingLength");

    await f.focus();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("textbox", { name: /Fin de la zona de frenado.*escribí el valor/ })).toBeVisible();
    await field.click();

    await expect(field).toBeFocused();
  });

  test("el campo del panel tiene un slider: arrastrarlo cambia el valor y un Ctrl+Z lo deshace en un paso", async ({ page }) => {
    await openWorkshop(page);
    await selectBraking(page);

    const panel = page.getByRole("complementary", { name: "Frenado" });
    const slider = panel.getByRole("slider", { name: "Largo de frenado" });
    const box = await slider.boundingBox();
    if (!box) throw new Error("Slider sin caja");
    await page.mouse.move(box.x + box.width * 0.5, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * 0.2, box.y + box.height / 2, { steps: 8 });
    await page.mouse.move(box.x + box.width * 0.3, box.y + box.height / 2, { steps: 4 });
    await page.mouse.up();

    const input = page.locator("#field-brakingLength");
    await expect(input).not.toHaveValue("60");
    await page.keyboard.press("Control+z");
    await expect(input).toHaveValue("60");
  });

  test("el selector de un eje de la personalizada se maneja con el teclado y Esc no cambia nada", async ({ page }) => {
    await openWorkshop(page);
    const trigger = page.getByRole("button", { name: /^Eje Y:/ });
    const before = await trigger.getAttribute("aria-label");

    await trigger.focus();
    await page.keyboard.press("ArrowDown");
    const list = page.getByRole("listbox", { name: "Eje Y" });
    await expect(list).toBeVisible();
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Escape");
    await expect(list).toBeHidden();
    await expect(trigger).toHaveAttribute("aria-label", before ?? "");

    await trigger.focus();
    await page.keyboard.press("Enter");
    await page.keyboard.press("Home");
    await page.keyboard.press("Enter");
    await expect(trigger).toHaveAttribute("aria-label", "Eje Y: Tiempo");
  });

  test("un segundo clic sobre un selector o un menú lo cierra", async ({ page }) => {
    await openWorkshop(page);
    const trigger = page.getByRole("button", { name: /^Eje Y:/ });
    const list = page.getByRole("listbox", { name: "Eje Y" });

    await trigger.click();
    await expect(list).toBeVisible();
    await trigger.click();
    await expect(list).toBeHidden();

    await verdict(page).click();
    const download = page.getByRole("button", { name: "Descargar", exact: true });
    const menu = page.getByRole("menu", { name: "Descargar", exact: true });
    await download.click();
    await expect(menu).toBeVisible();
    await download.click();
    await expect(menu).toBeHidden();
  });

  test("el select y el menú usan la misma fila: mismo alto, letra y sangría, sin check y con la unidad en la línea", async ({ page }) => {
    await openWorkshop(page);
    const rowStyle = (row: Locator) =>
      row.evaluate(element => {
        const style = getComputedStyle(element);
        return { height: element.getBoundingClientRect().height, fontSize: style.fontSize, fontWeight: style.fontWeight, paddingLeft: style.paddingLeft };
      });

    await page.getByRole("button", { name: /^Eje Y:/ }).click();
    const option = page.getByRole("listbox", { name: "Eje Y" }).getByRole("option").first();
    await expect(option).toBeVisible();
    // El mismo panel anclado que los menús.
    await expect(page.getByRole("listbox", { name: "Eje Y" })).toHaveClass(/\bpopover-panel\b/);
    const selectRow = await rowStyle(option);
    await expect(page.getByRole("listbox", { name: "Eje Y" }).locator("svg")).toHaveCount(0);
    const detail = await option.locator(".list-detail").boundingBox();
    const box = await option.boundingBox();
    if (!detail || !box) throw new Error("Fila sin caja");
    expect(detail.y).toBeGreaterThanOrEqual(box.y);
    expect(detail.y + detail.height).toBeLessThanOrEqual(box.y + box.height);
    expect(box.height).toBeLessThanOrEqual(36);
    await page.keyboard.press("Escape");

    await verdict(page).click();
    await page.getByRole("button", { name: "Descargar", exact: true }).click();
    const item = page.getByRole("menu", { name: "Descargar", exact: true }).getByRole("menuitem").first();
    await expect(item).toBeVisible();
    await expect(page.getByRole("menu", { name: "Descargar", exact: true })).toHaveClass(/\bpopover-panel\b/);
    expect(await rowStyle(item)).toEqual(selectRow);
  });

  test("el título del panel queda centrado con la X, con subtítulo y sin él", async ({ page }) => {
    await openWorkshop(page);
    const centered = async (name: string) => {
      const panel = page.getByRole("complementary", { name });
      await expect(panel).toBeVisible();
      const title = await panel.locator("header h2").locator("..").boundingBox();
      const close = await panel.getByRole("button", { name: "Cerrar panel" }).boundingBox();
      if (!title || !close) throw new Error("Sin caja");
      expect(Math.abs(title.y + title.height / 2 - (close.y + close.height / 2))).toBeLessThanOrEqual(1);
    };

    await verdict(page).click();
    await centered("Dictamen");
    await page.getByRole("button", { name: /Reglas/ }).click();
    await centered("Reglas y precisión");
  });

  test("un botón angosto corta el texto con «…» y el ícono no se achica", async ({ page }) => {
    await openWorkshop(page);
    await verdict(page).click();
    const button = page.getByRole("complementary", { name: "Dictamen" }).getByRole("button", { name: "Ver informe de certificación" });
    await button.evaluate(element => (element.style.width = "120px"));

    const measured = await button.evaluate(element => {
      const label = element.querySelector(".button-label");
      const icon = element.querySelector("svg");
      if (!label || !icon) return null;
      return {
        icon: icon.getBoundingClientRect().width,
        overflow: getComputedStyle(label).textOverflow,
        cut: label.scrollWidth > label.clientWidth
      };
    });
    expect(measured).toEqual({ icon: 15, overflow: "ellipsis", cut: true });
  });

  test("Reglas, Estimación, Gráficas y Vista presionados tienen el mismo fondo, también con el puntero encima", async ({ page }) => {
    await openWorkshop(page);
    const tokens = await page.evaluate(() => {
      const probe = document.createElement("div");
      probe.style.background = "var(--primary-soft)";
      probe.style.color = "var(--primary-strong)";
      document.body.append(probe);
      const style = getComputedStyle(probe);
      const resolved = { background: style.backgroundColor, color: style.color };
      probe.remove();
      return resolved;
    });
    // Los botones animan el fondo (0,15 s): se espera el valor final.
    const expectPressedLook = async (button: Locator) => {
      await button.hover();
      await expect
        .poll(() =>
          button.evaluate(element => {
            const style = getComputedStyle(element);
            return { background: style.backgroundColor, color: style.color };
          })
        )
        .toEqual(tokens);
    };

    const rules = page.getByRole("button", { name: "Reglas", exact: true });
    await rules.click();
    await expect(rules).toHaveAttribute("aria-pressed", "true");
    await expectPressedLook(rules);

    const estimate = page.getByRole("button", { name: "Estimación", exact: true });
    await estimate.click();
    await expect(estimate).toHaveAttribute("aria-pressed", "true");
    await expectPressedLook(estimate);

    const charts = page.getByRole("button", { name: "Gráficas", exact: true });
    await expect(charts).toHaveAttribute("aria-expanded", "true");
    await expectPressedLook(charts);

    const view = page.getByRole("button", { name: "Vista", exact: true });
    await view.click();
    await expect(view).toHaveAttribute("aria-expanded", "true");
    await expectPressedLook(view);
  });

  test("el selector de un eje, abajo de la pantalla, abre hacia arriba y dentro de la ventana", async ({ page }) => {
    await openWorkshop(page);
    const trigger = page.getByRole("button", { name: /^Eje Y:/ });
    await trigger.click();
    const list = page.getByRole("listbox", { name: "Eje Y" });
    await expect(list.getByRole("option").first()).toBeVisible();

    const box = await list.boundingBox();
    const anchor = await trigger.boundingBox();
    if (!box || !anchor) throw new Error("Sin caja");
    expect(box.y + box.height).toBeLessThanOrEqual(anchor.y + 1);
    expect(box.y).toBeGreaterThanOrEqual(0);
  });

  test("abierto con el mouse, flecha abajo en un select va a la opción siguiente a la elegida", async ({ page }) => {
    await openWorkshop(page);
    const trigger = page.getByRole("button", { name: /^Eje Y:/ });
    const listbox = page.getByRole("listbox", { name: "Eje Y" });
    await trigger.click();
    // El nombre de cada opción, sin su unidad (que va aparte, a la derecha).
    const names = await listbox.getByRole("option").evaluateAll(rows => rows.map(row => row.firstChild?.textContent?.trim() ?? ""));
    const selected = await listbox.getByRole("option").evaluateAll(rows => rows.findIndex(row => row.getAttribute("aria-selected") === "true"));
    const next = names[(selected + 1) % names.length];

    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Enter");
    await expect(trigger).toHaveAccessibleName(`Eje Y: ${next}`);
  });

  test("abrir «Descargar» con el mouse no resalta ninguna opción; con el teclado, la primera", async ({ page }) => {
    await openWorkshop(page);
    await verdict(page).click();
    const trigger = page.getByRole("button", { name: "Descargar", exact: true });
    const menu = page.getByRole("menu", { name: "Descargar", exact: true });

    await trigger.click();
    await expect(menu).toBeVisible();
    await expect(menu.locator(".list-row.is-active")).toHaveCount(0);
    const backgrounds = await menu.getByRole("menuitem").evaluateAll(rows => rows.map(row => getComputedStyle(row).backgroundColor));
    expect(new Set(backgrounds)).toEqual(new Set(["rgba(0, 0, 0, 0)"]));
    await page.keyboard.press("Escape");
    await expect(menu).toBeHidden();

    await trigger.focus();
    await page.keyboard.press("ArrowDown");
    await expect(menu.getByRole("menuitem").first()).toHaveClass(/is-active/);
  });

  test("la guía tiene pestañas accesibles", async ({ page }) => {
    await openWorkshop(page);
    await openHelp(page, "Guía");
    const tab = page.getByRole("tab", { name: "Criterios" });

    await tab.click();
    await expect(tab).toHaveAttribute("aria-selected", "true");
    await page.keyboard.press("ArrowRight");
    await expect(page.getByRole("tab", { name: "Modelo" })).toHaveAttribute("aria-selected", "true");
  });

  test("en el teléfono las tablas del informe se desplazan sin cortar texto ni desbordar la página", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await openWorkshop(page);
    await verdict(page).click();
    await page.getByRole("button", { name: /informe/i }).first().click();
    const report = page.getByRole("dialog", { name: /Informe/ });
    await expect(report).toBeVisible();

    const scrollers = report.locator(".table-scroll");
    expect(await scrollers.count()).toBeGreaterThan(0);
    const scrolls = await scrollers.first().evaluate(element => element.scrollWidth > element.clientWidth);
    expect(scrolls).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  });

  test("cada insignia explica su letra", async ({ page }) => {
    await openWorkshop(page);

    // Sin el cursor encima, el nombre del punto (sin los gestos: están en «Atajos de teclado»).
    await expect(page.getByRole("button", { name: /^Punto 2:/ })).toHaveAttribute("title", "B: Entrada al loop");
    // Con el cursor encima, la lectura dice la letra y el nombre.
    await handle(page, /^Inicio de la zona de frenado E/).hover();
    await expect(page.getByRole("tooltip")).toContainText("E · Inicio del frenado");
    await page.mouse.move(5, 300);
    // Durante la reproducción no hay manijas: quedan las insignias, con su nombre.
    await page.getByRole("button", { name: "Reproducir" }).click();
    await expect(page.getByRole("img", { name: /^E: / })).toHaveAttribute("title", /^E: Inicio de la zona de frenado/);
    await expect(page.getByRole("tooltip")).toHaveCount(0);
    await page.getByRole("button", { name: "Pausar" }).click();

    let panel = await openView(page);
    let legend = panel.getByRole("list", { name: "Puntos de la pista" });
    await expect(legend).toBeHidden();
    await panel.locator("summary", { hasText: "Puntos de la pista" }).click();
    await expect(legend.getByRole("listitem")).toHaveCount(7);
    await expect(legend).toContainText("este trazado no tiene puntos de paso");
    await expect(legend).toContainText("Inicio de la zona de frenado");

    // Se vuelve a abrir plegado, y dice qué letras tiene el trazado que se ve.
    await page.keyboard.press("Escape");
    await chooseInPicker(page, /^Bajada simple ¿/);
    panel = await openView(page);
    legend = panel.getByRole("list", { name: "Puntos de la pista" });
    await expect(legend).toBeHidden();
    await panel.locator("summary", { hasText: "Puntos de la pista" }).click();
    await expect(legend).toContainText("este trazado no tiene loop");
  });

  test("los campos aceptan coma decimal, la muestran y descartan lo ilegible", async ({ page }) => {
    await openWorkshop(page);
    await handle(page, /Cima del loop/).click();
    const radius = page.getByRole("complementary", { name: "Loop" }).getByRole("textbox", { name: "Radio en la cima" });

    await radius.fill("3,25");
    await radius.press("Enter");
    await expect(radius).toHaveValue("3,25");
    await expect(page.getByRole("complementary", { name: "Loop" }).getByRole("slider", { name: "Radio en la cima" })).toHaveAttribute("aria-valuetext", "3,25 m");

    await radius.fill("abc");
    await radius.press("Enter");
    await expect(radius).toHaveValue("3,25");
  });

  test("el slider del radio sigue el límite dinámico h_L/2", async ({ page }) => {
    await openWorkshop(page);
    await handle(page, /Cima del loop/).click();
    const panel = page.getByRole("complementary", { name: "Loop" });

    // h_L no baja de 2R (5 m → 10 m): con 12 m, el radio llega como mucho a 6 m.
    const height = panel.getByRole("textbox", { name: "Altura del loop" });
    await height.fill("12");
    await height.press("Enter");
    await panel.getByRole("slider", { name: "Radio en la cima" }).focus();
    await page.keyboard.press("End");

    await expect(panel.getByRole("textbox", { name: "Radio en la cima" })).toHaveValue("6,00");
  });

  test("volver al menú y entrar de nuevo conserva el diseño, y el menú no deshace cambios", async ({ page }) => {
    await openWorkshop(page);
    await dragBrakeEndTowardsEntry(page, 60);
    const designed = await brakeEnd(page).getAttribute("aria-valuenow");

    await page.getByRole("button", { name: "Volver al menú" }).click();
    await expect(page.getByRole("button", { name: /Diseñar y certificar/ })).toBeVisible();
    await page.keyboard.press("Control+z");
    await page.getByRole("button", { name: /Diseñar y certificar/ }).click();

    await expect(brakeEnd(page)).toHaveAttribute("aria-valuenow", designed ?? "");
  });

  test("sin desborde horizontal en 1440, 1024, 700 y 390 px y sin errores de consola", async ({ page }) => {
    const errors: string[] = [];
    page.on("console", message => {
      if (message.type() === "error") errors.push(message.text());
    });
    page.on("pageerror", error => errors.push(error.message));

    await openWorkshop(page);

    for (const width of [1440, 1024, 700, 390]) {
      await page.setViewportSize({ width, height: 860 });
      await page.waitForTimeout(150);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow, `desborde a ${width} px`).toBeLessThanOrEqual(0);
      await expect(verdict(page)).toBeVisible();
      await expect(page.getByRole("button", { name: "Reproducir" })).toBeVisible();
    }

    await page.keyboard.press("Escape");
    expect(errors).toEqual([]);
  });
});

test.describe("Menú", () => {
  test("el menú muestra el logo y un video de fondo silencioso con póster", async ({ page }) => {
    await page.goto("/");

    const logo = page.locator("img.menu-logo");
    await expect(logo).toBeVisible();
    await expect.poll(() => logo.evaluate(image => (image as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);

    const video = page.locator(".menu-screen video");
    await expect(video).toHaveCount(1);
    await expect(video).toHaveAttribute("poster", /\.webp$/);
    expect(await video.evaluate(element => (element as HTMLVideoElement).muted)).toBe(true);
  });

  test("si el navegador no deja reproducir el video (iOS en bajo consumo), queda el póster sin controles", async ({ page }) => {
    await page.addInitScript(() => {
      HTMLMediaElement.prototype.play = () => Promise.reject(new DOMException("Bloqueado", "NotAllowedError"));
    });
    await page.goto("/");

    await expect(page.locator("img.menu-logo")).toBeVisible();
    await expect(page.locator(".menu-screen video")).toHaveCount(0);
    const background = await page.locator(".menu-screen").evaluate(element => getComputedStyle(element).backgroundImage);
    expect(background).toContain("poster.webp");
  });

  test("una reproducción interrumpida (no bloqueada) no quita el video del menú", async ({ page }) => {
    await page.addInitScript(() => {
      HTMLMediaElement.prototype.play = () => Promise.reject(new DOMException("Interrumpida", "AbortError"));
    });
    await page.goto("/");

    await expect(page.locator("img.menu-logo")).toBeVisible();
    await page.waitForTimeout(300);
    await expect(page.locator(".menu-screen video")).toHaveCount(1);
  });

  test("con movimiento reducido el menú no reproduce video y queda el póster", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");

    await expect(page.locator("img.menu-logo")).toBeVisible();
    await expect(page.locator(".menu-screen video")).toHaveCount(0);
    const background = await page.locator(".menu-screen").evaluate(element => getComputedStyle(element).backgroundImage);
    expect(background).toContain("poster.webp");
  });
});

/** Textos que solo aparecen en el código de cada pieza diferida. */
const CODE_MARKERS = {
  charts: "Check that a complete date adapter is provided",
  workshop: "Tren y pasajeros",
  report: "Informe de certificación · ",
  guide: "No aprueban (para comparar)",
  pdf: "addVirtualFileSystem"
};

/** Junta el código de cada módulo JS que descarga la página. */
function collectCode(page: Page) {
  const bodies: string[] = [];
  page.on("response", async response => {
    if (!response.url().endsWith(".js") && !response.url().includes(".js?")) return;
    bodies.push(await response.text().catch(() => ""));
  });
  return { has: (marker: string) => bodies.some(body => body.includes(marker)) };
}

test.describe("Carga bajo demanda", () => {
  test("si el taller no se descarga (con su CSS y la física), lo dice y «Recargar la página» lo abre con estilos", async ({ page }) => {
    const broken = /(Workshop|physics)-[^/]*\.(js|css)/;
    await page.route(broken, route => route.abort());
    await page.goto("/");
    await page.getByRole("button", { name: /Diseñar y certificar/ }).click();
    await expect(page.getByRole("alert")).toContainText("No se pudo descargar el taller");

    await page.unroute(broken);
    await page.getByRole("button", { name: "Recargar la página" }).click();
    await page.getByRole("button", { name: /Diseñar y certificar/ }).click();
    await expect(verdict(page)).toContainText(/Aprobado|Rechazado/, { timeout: 15_000 });
    expect(await page.locator(".workshop").evaluate(element => getComputedStyle(element).position)).toBe("fixed");
  });

  test("sin red, el PDF avisa y «Reintentar» lo descarga cuando vuelve", async ({ page }) => {
    const engine = /(pdfmake|vfs_fonts)[^/]*\.js/;
    await page.route(engine, route => route.abort());
    await openWorkshop(page);
    await verdict(page).click();
    await page.getByRole("button", { name: "Descargar", exact: true }).click();
    await page.getByRole("menuitem", { name: "Informe (PDF)" }).click();
    const alert = page.getByRole("alert").filter({ hasText: "No se pudo generar el PDF" });
    await expect(alert).toBeVisible();

    await page.unroute(engine);
    const [download] = await Promise.all([page.waitForEvent("download"), alert.getByRole("button", { name: "Reintentar" }).click()]);
    expect(download.suggestedFilename()).toMatch(/\.pdf$/);
    await expect(alert).toHaveCount(0);
  });

  test("con el informe abierto, si el PDF falla el aviso aparece dentro del informe y «Reintentar» lo descarga", async ({ page }) => {
    const engine = /(pdfmake|vfs_fonts)[^/]*\.js/;
    await page.route(engine, route => route.abort());
    await openWorkshop(page);
    await verdict(page).click();
    await page.getByRole("button", { name: "Ver informe de certificación" }).click();
    const report = page.getByRole("dialog", { name: /Informe de certificación/ });
    await downloadFromReport(page, report, "Informe (PDF)");

    const alert = report.getByRole("alert").filter({ hasText: "No se pudo generar el PDF" });
    await expect(alert).toBeVisible();
    await page.unroute(engine);
    const [download] = await Promise.all([page.waitForEvent("download"), alert.getByRole("button", { name: "Reintentar" }).click()]);
    expect(download.suggestedFilename()).toMatch(/\.pdf$/);
  });

  test("Ctrl+P con el informe abierto imprime el documento del informe", async ({ page }) => {
    await page.addInitScript(() => {
      window.print = () => {
        const key = window === window.top ? "workshopPrints" : "reportPrints";
        const body = window.top?.document.body;
        if (body) body.dataset[key] = String(Number(body.dataset[key] ?? "0") + 1);
      };
    });
    await openWorkshop(page);
    await verdict(page).click();
    await page.getByRole("button", { name: "Ver informe de certificación" }).click();
    await expect(page.getByRole("dialog", { name: /Informe de certificación/ })).toBeVisible();
    await page.keyboard.press("Control+p");

    await expect(page.locator("body")).toHaveAttribute("data-report-prints", "1", { timeout: 15_000 });
    expect(await page.locator("body").getAttribute("data-workshop-prints")).toBeNull();
  });

  test("el motor del PDF no viaja con el taller; se precarga al abrir el Dictamen y el PDF sale sin red", async ({ page }) => {
    const code = collectCode(page);
    await openWorkshop(page);
    await page.waitForTimeout(3000);
    expect(code.has(CODE_MARKERS.pdf)).toBe(false);

    await verdict(page).click();
    await expect.poll(() => code.has(CODE_MARKERS.pdf), { timeout: 10_000 }).toBe(true);
    await page.context().setOffline(true);
    await page.getByRole("button", { name: "Descargar", exact: true }).click();
    const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("menuitem", { name: "Informe (PDF)" }).click()]);
    expect(download.suggestedFilename()).toMatch(/\.pdf$/);
  });

  test("si el informe falla y vuelve la red, «Reintentar» lo abre con sus estilos", async ({ page }) => {
    const broken = /ReportDialog-[^/]*\.(js|css)/;
    await page.route(broken, route => route.abort());
    await openWorkshop(page);
    await verdict(page).click();
    await page.getByRole("button", { name: "Ver informe de certificación" }).click();
    await expect(page.getByRole("alert")).toContainText("No se pudo descargar el informe");

    await page.unroute(broken);
    await page.getByRole("button", { name: "Reintentar" }).click();
    const dialog = page.getByRole("dialog", { name: /Informe de certificación/ });
    await expect(dialog).toBeVisible();
    expect(await dialog.evaluate(element => getComputedStyle(element).borderRadius)).toBe("20px");
  });

  test("con el taller abierto, las piezas diferidas se precargan: la guía y el informe abren aunque se corte la red", async ({ page }) => {
    const code = collectCode(page);
    await openWorkshop(page);
    await expect.poll(() => code.has(CODE_MARKERS.guide) && code.has(CODE_MARKERS.report), { timeout: 10_000 }).toBe(true);

    await page.context().setOffline(true);
    await openHelp(page, "Guía");
    await expect(page.getByRole("dialog", { name: "Guía" })).toBeVisible();
    await page.keyboard.press("Escape");
    await verdict(page).click();
    await page.getByRole("button", { name: "Ver informe de certificación" }).click();
    await expect(page.getByRole("dialog", { name: /Informe de certificación/ })).toBeVisible();
  });

  test("si falla la precarga en reposo no aparece ningún aviso; aparece recién al pedir la pieza", async ({ page }) => {
    await page.route(/(Guide|ReportDialog)-[^/]*\.js/, route => route.abort());
    await openWorkshop(page);
    await page.waitForTimeout(3000);

    await expect(page.getByRole("alert")).toHaveCount(0);
    await openHelp(page, "Guía");
    await expect(page.getByRole("alert").filter({ hasText: "la guía" })).toBeVisible();
    await expect(page.getByRole("alert").filter({ hasText: "el informe" })).toHaveCount(0);
  });

  test("los avisos de descargas fallidas se apilan sin taparse y se pueden cerrar", async ({ page }) => {
    await page.route(/(Guide|ReportDialog)-[^/]*\.js/, route => route.abort());
    await openWorkshop(page);

    await openHelp(page, "Guía");
    await verdict(page).click();
    await page.getByRole("button", { name: "Ver informe de certificación" }).click();
    const guide = page.getByRole("alert").filter({ hasText: "la guía" });
    const report = page.getByRole("alert").filter({ hasText: "el informe" });
    await expect(guide).toBeVisible();
    await expect(report).toBeVisible();

    const a = await guide.boundingBox();
    const b = await report.boundingBox();
    if (!a || !b) throw new Error("Aviso sin caja");
    const overlap = a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
    expect(overlap).toBe(false);

    await guide.getByRole("button", { name: "Cerrar aviso" }).click();
    await expect(guide).toHaveCount(0);
    await expect(report).toBeVisible();
  });

  test("la portada solo enlaza el código del menú: ni el taller, ni Chart.js, ni los diálogos", async ({ request }) => {
    const html = await (await request.get("/")).text();
    const scripts = [...html.matchAll(/<(?:script[^>]*\ssrc|link[^>]*rel="modulepreload"[^>]*\shref)="([^"]+\.js)"/g)].map(match => match[1]);
    const code = (await Promise.all(scripts.map(async src => (await request.get(src)).text()))).join("\n");

    expect(scripts.length).toBeGreaterThan(0);
    for (const [piece, marker] of Object.entries(CODE_MARKERS)) expect(code.includes(marker), `${piece} en la portada`).toBe(false);
  });

  test("en el teléfono la telemetría arranca plegada y al abrirla dibuja sus gráficas; la guía abre al primer toque", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await openWorkshop(page);
    await expect(page.locator(".telemetry canvas")).toHaveCount(0);

    await page.getByRole("button", { name: "Gráficas", exact: true }).click();
    await expect(page.locator(".telemetry canvas").first()).toBeVisible();

    await page.setViewportSize({ width: 1440, height: 900 });
    await openHelp(page, "Guía");
    await expect(page.getByRole("dialog", { name: "Guía" })).toBeVisible();
  });

  test("el panel dibuja las ocho gráficas sin errores", async ({ page }) => {
    const errors: string[] = [];
    page.on("console", message => {
      if (message.type() === "error") errors.push(message.text());
    });
    page.on("pageerror", error => errors.push(error.message));
    await openWorkshop(page);

    await page.getByRole("button", { name: "Saltar al final" }).click();
    const canvases = page.locator(".telemetry canvas");
    await expect(canvases).toHaveCount(8);

    // Pasar por una gráfica dibuja el tooltip sin errores.
    const box = await canvases.first().boundingBox();
    if (!box) throw new Error("Gráfica sin caja");
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.waitForTimeout(200);
    expect(errors).toEqual([]);
  });

  test("las gráficas descargadas miden 1600 × 900 a cualquier ancho de ventana", async ({ page }) => {
    for (const viewport of [{ width: 1440, height: 900 }, { width: 900, height: 900 }]) {
      await page.setViewportSize(viewport);
      await openWorkshop(page);
      await openCharts(page);
      await page.getByRole("button", { name: "Saltar al final" }).click();

      const card = chartCard(page, "Fuerza g");
      const [download] = await Promise.all([page.waitForEvent("download"), card.getByRole("button", { name: "Descargar PNG" }).click()]);
      expect(download.suggestedFilename()).toMatch(/^grafica-load-trazado-del-anexo-\d{4}-\d{2}-\d{2}-\d{4}\.png$/);
      const bytes = await readDownload(download);
      expect(pngSize(bytes), `a ${viewport.width} px`).toEqual({ width: 1600, height: 900 });
    }
  });
});

test.describe("Primera visita", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test("aparece el recorrido guiado: diez pasos que resaltan cada parte, no vuelve a aparecer y la Ayuda lo reabre", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: /Diseñar y certificar/ }).click();

    const first = page.getByRole("dialog", { name: "La pista" });
    await expect(first).toBeVisible({ timeout: 15_000 });
    await expect(first).toContainText("Paso 1 de 10");
    await expect(page.getByText(/Arrastrá los círculos .* tocá un punto para ver sus opciones/)).toHaveCount(0);

    for (let step = 1; step < 10; step++) await page.getByRole("button", { name: "Siguiente" }).click();
    const last = page.getByRole("dialog", { name: "Ayuda" });
    await expect(last).toContainText("Paso 10 de 10");
    await expect(last).toContainText("La guía, este recorrido, los atajos y los créditos están acá.");
    // Las dos cajas en el mismo instante: la tarjeta se desliza entre pasos.
    const room = await last.evaluate(card => card.getBoundingClientRect().right - (card.querySelector("[data-primary]")?.getBoundingClientRect().right ?? Infinity));
    expect(room, "«Empezar a diseñar» entra en la tarjeta").toBeGreaterThanOrEqual(8);
    await page.getByRole("button", { name: "Empezar a diseñar" }).click();
    await expect(page.getByRole("dialog", { name: "Ayuda" })).toHaveCount(0);

    // Ya se vio: al volver no aparece.
    await page.reload();
    await page.getByRole("button", { name: /Diseñar y certificar/ }).click();
    await expect(verdict(page)).toContainText(/Aprobado|Rechazado/, { timeout: 15_000 });
    await expect(page.getByRole("dialog", { name: "La pista" })).toHaveCount(0);

    // Desde la Ayuda se vuelve a abrir; Esc lo cierra.
    await openHelp(page, "Recorrido guiado");
    await expect(page.getByRole("dialog", { name: "La pista" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog", { name: "La pista" })).toHaveCount(0);
  });
});

test.describe("Pantalla táctil", () => {
  test.use({ hasTouch: true });

  test("con el dedo, el borde de las gráficas tiene 24 px de agarre", async ({ page }) => {
    await openWorkshop(page);
    await openCharts(page);

    const edge = await page.getByRole("separator", { name: "Alto de las gráficas" }).boundingBox();

    expect(edge?.height).toBe(24);
  });

  for (const [device, width, height] of [["teléfono", 390, 844], ["tableta", 768, 1024]] as const) {
    test(`con el dedo (${device}), el agarre del borde no tapa los controles de la cabecera de las gráficas`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await openWorkshop(page);
      await openCharts(page);
      const edge = await page.getByRole("separator", { name: "Alto de las gráficas" }).boundingBox();
      if (!edge) throw new Error("Sin borde");
      const controls = page.locator(".telemetry header").locator('button, [role="radio"]');

      const covered = await controls.evaluateAll(
        (nodes, bottom) =>
          nodes
            .filter(node => {
              const box = node.getBoundingClientRect();
              return box.width > 0 && box.top < bottom;
            })
            .flatMap(node => {
              const box = node.getBoundingClientRect();
              const hit = document.elementFromPoint(box.left + box.width / 2, box.top + 2);
              return hit && node.contains(hit) ? [] : [node.getAttribute("aria-label") ?? node.textContent?.trim() ?? "?"];
            }),
        edge.y + edge.height
      );

      expect(covered).toEqual([]);
    });
  }

  test("en el teléfono, el problema del Dictamen y su vista previa quedan a la vista por encima de la hoja", async ({ page }) => {
    // Un teléfono bajo: la hoja del problema tapa la mitad de abajo del lienzo, donde está el loop.
    await page.setViewportSize({ width: 375, height: 667 });
    await openWorkshop(page);
    await chooseInPicker(page, /Loop circular/);
    await verdict(page).click();
    await page.getByRole("complementary", { name: "Dictamen" }).getByRole("list", { name: "Incumplimientos" }).getByRole("button").first().click();

    const panel = issuePanel(page);
    const pin = page.getByRole("button", { name: /^Problema: Fuerza g demasiado alta/ });
    const pinAboveSheet = async () => {
      const sheet = await panel.boundingBox();
      const marker = await pin.boundingBox();
      return !!sheet && !!marker && marker.y + marker.height <= sheet.y;
    };
    await expect.poll(pinAboveSheet).toBe(true);

    const card = fixCards(page).first();
    await expect(card).toBeVisible({ timeout: 30_000 });
    await card.tap();
    await expect(card).toHaveAttribute("data-previewing", "true");
    await expect.poll(pinAboveSheet).toBe(true);
  });

  test("si la tarjeta aparece bajo un cursor quieto, el primer toque igual solo la muestra", async ({ page }) => {
    await openWorkshop(page);
    await chooseInPicker(page, /Loop circular/);
    // El cursor queda donde va a aparecer la primera corrección: la muestra al aparecer.
    const pin = page.getByRole("button", { name: /^Problema: Fuerza g demasiado alta/ });
    await pin.tap();
    const card = fixCards(page).first();
    await expect(card).toBeVisible({ timeout: 30_000 });
    const box = await card.boundingBox();
    await issuePanel(page).getByRole("button", { name: "Cerrar panel" }).tap();
    await page.mouse.move(box!.x + box!.width / 2, box!.y + box!.height / 2);
    await pin.tap();
    await expect(card).toHaveAttribute("data-previewing", "true");

    await card.tap();
    await expect(card.getByText("Tocá de nuevo para aplicar")).toBeVisible();
    await expect(verdict(page)).toContainText(/Rechazado/);

    await card.tap();
    await expect(verdict(page)).toContainText("Aprobado");
  });

  test("al tocar, el primer toque previsualiza y el segundo aplica", async ({ page }) => {
    await openWorkshop(page);
    await chooseInPicker(page, /Loop circular/);
    await page.getByRole("button", { name: /^Problema: Fuerza g demasiado alta/ }).tap();
    const card = fixCards(page).first();
    await expect(card).toBeVisible({ timeout: 30_000 });

    await card.tap();
    await expect(card).toHaveAttribute("data-previewing", "true");
    await expect(card.getByText("Tocá de nuevo para aplicar")).toBeVisible();
    await expect(verdict(page)).toContainText(/Rechazado/);

    await card.tap();
    await expect(verdict(page)).toContainText("Aprobado");
  });
});

test.describe("Panel de gráficas", () => {
  test("a 1440 × 900 las ocho gráficas forman dos filas de cuatro, sin desplazar el panel", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await openWorkshop(page);
    await openCharts(page);

    const rows = new Map<number, number>();
    for (const { y } of await cardOrigins(page)) rows.set(y, (rows.get(y) ?? 0) + 1);
    expect([...rows.values()]).toEqual([4, 4]);
    expect(await page.locator("#telemetry-body").evaluate(body => body.scrollHeight <= body.clientHeight + 1)).toBe(true);
  });

  test("a 900 de ancho hay dos columnas; en el teléfono, una", async ({ page }) => {
    await page.setViewportSize({ width: 900, height: 900 });
    await openWorkshop(page);
    await openCharts(page);
    expect(new Set((await cardOrigins(page)).map(origin => origin.x)).size).toBe(2);

    await page.setViewportSize({ width: 390, height: 844 });
    await openWorkshop(page);
    await openCharts(page);
    expect(new Set((await cardOrigins(page)).map(origin => origin.x)).size).toBe(1);
  });

  test("la personalizada grafica la magnitud elegida contra la elegida, sin errores al pasar el puntero", async ({ page }) => {
    const errors: string[] = [];
    page.on("console", message => {
      if (message.type() === "error") errors.push(message.text());
    });
    page.on("pageerror", error => errors.push(error.message));
    await page.setViewportSize({ width: 1440, height: 900 });
    await openWorkshop(page);
    await openCharts(page);
    await expect(chartCard(page, "Personalizada: Altura vs. tiempo")).toBeVisible();

    await chooseAxis(page, "Eje Y", "Rapidez");
    await chooseAxis(page, "Eje X", "Altura");

    const card = chartCard(page, "Personalizada: Rapidez vs. altura");
    await expect(card).toBeVisible();
    await expect(card.getByRole("img")).toHaveAccessibleName(/^Rapidez vs\. altura/);
    const box = await card.locator("canvas").boundingBox();
    if (!box) throw new Error("Gráfica sin caja");
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.move(box.x + box.width / 3, box.y + box.height / 2);
    await page.getByRole("slider", { name: "Línea de tiempo del recorrido" }).fill("10");
    await page.waitForTimeout(300);
    expect(errors).toEqual([]);
  });

  test("mientras se audita, «Descargar PNG» queda deshabilitado", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await openWorkshop(page);
    await chooseInPicker(page, /Loop circular/);
    await expect(verdict(page)).toContainText(/Rechazado/);
    await openCharts(page);
    const download = chartCard(page, "Fuerza g").getByRole("button", { name: "Descargar PNG" });
    await expect(download).toBeEnabled();

    // Como en «mientras se audita un diseño nuevo…»: el worker queda ocupado y el diseño nuevo (la cima A más alta) espera su dictamen.
    const auditWorker = page.workers().find(worker => /audit/.test(worker.url()));
    expect(auditWorker).toBeTruthy();
    const busy = auditWorker!.evaluate(() => {
      const until = Date.now() + 4000;
      while (Date.now() < until);
    });
    await page.waitForTimeout(300);
    await handle(page, /Cima de la subida A/).press("ArrowUp");
    await expect(verdict(page)).toContainText(/Auditando/);
    await expect(download).toBeDisabled();

    await busy;
    await expect(verdict(page)).toContainText(/Rechazado/);
    await expect(download).toBeEnabled();
  });

  test("el botón «Gráficas» tiene ícono y texto, sin flecha", async ({ page }) => {
    await openWorkshop(page);

    await expect(chartsToggle(page)).toHaveText("Gráficas");
    await expect(chartsToggle(page).locator("svg")).toHaveCount(1);
    expect(await page.locator("body").innerText()).not.toContain("Telemetría");
  });

  test("el tiempo se lee en la píldora, no se repite en las lecturas, y sigue al cabezal", async ({ page }) => {
    await openWorkshop(page);

    await page.getByRole("slider", { name: "Línea de tiempo del recorrido" }).fill("10");

    await expect(page.locator(".pill .time")).toHaveText(/^t = 10,0 \//);
    await expect(page.locator(".readings dt").filter({ hasText: "Tiempo" })).toHaveCount(0);
  });

  test("en el teléfono las lecturas no desbordan", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await openWorkshop(page);

    const readings = page.locator(".readings");
    await expect(readings).toBeVisible();
    expect(await readings.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true);
  });

  test("«Descargar todas (ZIP)» trae las ocho gráficas del panel, a 1600 × 900", async ({ page }) => {
    await openWorkshop(page);
    await openCharts(page);
    await page.getByRole("radiogroup", { name: "Eje horizontal" }).getByRole("radio", { name: "Posición" }).click();

    const [download] = await Promise.all([
      page.waitForEvent("download", { timeout: 30_000 }),
      page.getByRole("button", { name: "Descargar todas (ZIP)" }).click()
    ]);
    expect(download.suggestedFilename()).toMatch(/^graficas-trazado-del-anexo-.*\.zip$/);

    const files = unzipSync(new Uint8Array(await readDownload(download)));
    const names = Object.keys(files).filter(name => /^grafica-.*\.png$/.test(name));
    expect(names).toHaveLength(8);
    expect(names.some(name => name.startsWith("grafica-personalizada-height-vs-time-"))).toBe(true);
    expect(pngSize(Buffer.from(files[names[0]]))).toEqual({ width: 1600, height: 900 });
  });

  test("arrastrar el borde de las gráficas cambia su alto, se recuerda al volver y el doble clic lo restablece", async ({ page }) => {
    await openWorkshop(page);
    await openCharts(page);
    const edge = page.getByRole("separator", { name: "Alto de las gráficas" });
    const before = await chartsHeight(page);

    const at = await center(edge);
    await page.mouse.move(at.x, at.y);
    await page.mouse.down();
    await page.mouse.move(at.x, at.y - 100, { steps: 5 });
    await page.mouse.up();
    await expect.poll(async () => Math.abs((await chartsHeight(page)) - (before + 100))).toBeLessThanOrEqual(2);

    await page.reload();
    await openWorkshop(page);
    await openCharts(page);
    await expect.poll(async () => Math.abs((await chartsHeight(page)) - (before + 100))).toBeLessThanOrEqual(2);

    await edge.dblclick();
    await expect.poll(async () => Math.abs((await chartsHeight(page)) - (360))).toBeLessThanOrEqual(2);
  });

  test("con el teclado, ↑ agranda 16 px y Enter lo restablece", async ({ page }) => {
    await openWorkshop(page);
    await openCharts(page);
    const edge = page.getByRole("separator", { name: "Alto de las gráficas" });

    await edge.focus();
    await page.keyboard.press("ArrowUp");
    await expect(edge).toHaveAttribute("aria-valuenow", "376");
    await expect.poll(async () => Math.abs((await chartsHeight(page)) - (376))).toBeLessThanOrEqual(2);

    await page.keyboard.press("Enter");
    await expect(edge).toHaveAttribute("aria-valuenow", "360");
    await expect.poll(async () => Math.abs((await chartsHeight(page)) - (360))).toBeLessThanOrEqual(2);
  });

  test("el alto no pasa del 65 % de la ventana ni baja del mínimo, aunque lo guardado sea mayor", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await openWorkshop(page);
    await page.evaluate(() => localStorage.setItem("coaster-certifier:graficas-alto", "2000"));
    await page.reload();
    await openWorkshop(page);
    await openCharts(page);

    expect(await chartsHeight(page)).toBeLessThanOrEqual(585 + 1);
    expect((await page.locator(".stage canvas").boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(200);

    const at = await center(page.getByRole("separator", { name: "Alto de las gráficas" }));
    await page.mouse.move(at.x, at.y);
    await page.mouse.down();
    await page.mouse.move(at.x, at.y + 1000, { steps: 5 });
    await page.mouse.up();
    expect(await chartsHeight(page)).toBeGreaterThanOrEqual(200 - 1);
  });

  test("en una laptop de 1366 × 650 el panel abre más bajo y el lienzo conserva su lugar", async ({ page }) => {
    await page.setViewportSize({ width: 1366, height: 650 });
    await openWorkshop(page);
    await expect(chartsToggle(page)).toHaveAttribute("aria-expanded", "true");
    await expect(chartCards(page)).toHaveCount(8);

    await expect.poll(async () => Math.abs((await chartsHeight(page)) - 260)).toBeLessThanOrEqual(2);
    expect((await page.locator(".stage canvas").boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(280);
  });

  test("en una ventana baja el panel de gráficas arranca cerrado", async ({ page }) => {
    await page.setViewportSize({ width: 900, height: 390 });
    await openWorkshop(page);

    await expect(chartsToggle(page)).toHaveAttribute("aria-expanded", "false");
  });

  test("el borde no desplaza la página con el dedo", async ({ page }) => {
    await openWorkshop(page);
    await openCharts(page);

    await expect(page.getByRole("separator", { name: "Alto de las gráficas" })).toHaveCSS("touch-action", "none");
  });

  test("«Ampliar» muestra esa gráfica sola en todo el panel; «Volver» y Esc regresan con el foco en su «Ampliar»", async ({ page }) => {
    await openWorkshop(page);
    await openCharts(page);
    const canvases = page.locator(".telemetry canvas");
    const card = chartCard(page, "Fuerza g");

    await card.getByRole("button", { name: "Ampliar" }).click();
    await expect(canvases).toHaveCount(1);
    expect((await card.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual((await chartsHeight(page)) - 40);
    const back = card.getByRole("button", { name: "Volver" });
    await expect(back).toBeFocused();

    await page.keyboard.press("Enter");
    await expect(canvases).toHaveCount(8);
    await expect(chartCard(page, "Fuerza g").getByRole("button", { name: "Ampliar" })).toBeFocused();

    await chartCard(page, "Fuerza g").getByRole("button", { name: "Ampliar" }).click();
    await expect(canvases).toHaveCount(1);
    await page.keyboard.press("Escape");
    await expect(canvases).toHaveCount(8);
    await expect(chartCard(page, "Fuerza g").getByRole("button", { name: "Ampliar" })).toBeFocused();
  });

  test("con un panel lateral abierto, Esc vuelve de la gráfica ampliada sin cerrar el panel", async ({ page }) => {
    await openWorkshop(page);
    await openCharts(page);
    await page.getByRole("button", { name: "Reglas", exact: true }).click();
    const rules = page.getByRole("complementary", { name: "Reglas y precisión" });
    await expect(rules).toBeVisible();

    await chartCard(page, "Rapidez").getByRole("button", { name: "Ampliar" }).click();
    await expect(page.locator(".telemetry canvas")).toHaveCount(1);
    await page.keyboard.press("Escape");

    await expect(page.locator(".telemetry canvas")).toHaveCount(8);
    await expect(rules).toBeVisible();
  });

  test("con una gráfica ampliada, Esc desde la fila de estado vuelve a la grilla y no cierra el panel lateral", async ({ page }) => {
    await openWorkshop(page);
    await openCharts(page);
    await page.getByRole("button", { name: "Reglas", exact: true }).click();
    const rules = page.getByRole("complementary", { name: "Reglas y precisión" });
    await chartCard(page, "Rapidez").getByRole("button", { name: "Ampliar" }).click();
    await expect(page.locator(".telemetry canvas")).toHaveCount(1);

    await page.getByRole("button", { name: "Descargar todas (ZIP)" }).focus();
    await page.keyboard.press("Escape");

    await expect(page.locator(".telemetry canvas")).toHaveCount(8);
    await expect(rules).toBeVisible();
  });

  test("la grilla ampliada tiene nombre para un lector de pantalla", async ({ page }) => {
    await openWorkshop(page);
    await openCharts(page);

    await chartCard(page, "Rapidez").getByRole("button", { name: "Ampliar" }).click();

    await expect(page.getByRole("group", { name: "Gráfica ampliada: Rapidez" })).toBeVisible();
  });

  test("un clic sin arrastrar el borde no cambia el alto recordado", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await openWorkshop(page);
    await page.evaluate(() => localStorage.setItem("coaster-certifier:graficas-alto", "2000"));
    await page.reload();
    await openWorkshop(page);
    await openCharts(page);

    const at = await center(page.getByRole("separator", { name: "Alto de las gráficas" }));
    await page.mouse.click(at.x, at.y);

    expect(await page.evaluate(() => localStorage.getItem("coaster-certifier:graficas-alto"))).toBe("2000");
  });

  test("si «Descargar PNG» falla, se avisa y se puede reintentar", async ({ page }) => {
    await openWorkshop(page);
    await openCharts(page);
    await page.evaluate(() => {
      HTMLCanvasElement.prototype.toDataURL = () => {
        throw new Error("lienzo roto a propósito");
      };
    });

    await chartCard(page, "Rapidez").getByRole("button", { name: "Descargar PNG" }).click();

    const notices = page.getByRole("region", { name: "Avisos" });
    await expect(notices.getByText("No se pudo descargar la gráfica «Rapidez».")).toBeVisible();
    await expect(notices.getByRole("button", { name: "Reintentar" })).toBeVisible();
  });

  test("tras un clic sobre la gráfica ampliada, Esc también vuelve", async ({ page }) => {
    await openWorkshop(page);
    await openCharts(page);
    await chartCard(page, "Rapidez").getByRole("button", { name: "Ampliar" }).click();
    const canvas = page.locator(".telemetry canvas");
    await expect(canvas).toHaveCount(1);

    const at = await center(canvas);
    await page.mouse.click(at.x, at.y);
    await page.keyboard.press("Escape");

    await expect(canvas).toHaveCount(8);
  });

  test("Esc con una lista abierta solo la cierra", async ({ page }) => {
    await openWorkshop(page);
    await openCharts(page);
    const custom = chartCard(page, "Personalizada: Altura vs. tiempo");
    await custom.getByRole("button", { name: "Ampliar" }).click();
    await expect(page.locator(".telemetry canvas")).toHaveCount(1);

    await custom.getByRole("button", { name: /^Eje Y/ }).click();
    const list = page.getByRole("listbox", { name: "Eje Y" });
    await expect(list).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(list).toBeHidden();
    await expect(page.locator(".telemetry canvas")).toHaveCount(1);

    await page.keyboard.press("Escape");
    await expect(page.locator(".telemetry canvas")).toHaveCount(8);
  });
});
