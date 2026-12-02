import { describe, test, expect } from "vitest";
import { unzipSync, strFromU8 } from "fflate";
import { fileSlug, fileStamp, reportFileName, chartFileName } from "../src/lib/report/files.ts";
import { zipFiles, dataUrlBytes } from "../src/lib/report/bundle.ts";

const DATE = new Date(2026, 11, 2, 9, 5);

describe("nombres de archivo", () => {
  test("el nombre del diseño queda legible y seguro", () => {
    expect(fileSlug("Diseño basado en «Loop circular»")).toBe("diseno-basado-en-loop-circular");
    expect(fileSlug("Loop circular: siempre supera 5 g")).toBe("loop-circular-siempre-supera-5-g");
    expect(fileSlug("<b>")).toBe("b");
    expect(fileSlug("a".repeat(200))).toHaveLength(60);
    expect(fileSlug(`${"a".repeat(59)} bbb`)).toBe("a".repeat(59));
    expect(fileSlug("«»")).toBe("diseno");
  });

  test("la marca de tiempo es local y ordenable", () => {
    expect(fileStamp(DATE)).toBe("2026-12-02-0905");
  });

  test("cada descarga tiene su prefijo y extensión", () => {
    const name = kind => reportFileName(kind, "Trazado del anexo", DATE);
    expect(name("pdf")).toBe("informe-trazado-del-anexo-2026-12-02-0905.pdf");
    expect(name("html")).toBe("informe-trazado-del-anexo-2026-12-02-0905.html");
    expect(name("csv")).toBe("datos-trazado-del-anexo-2026-12-02-0905.csv");
    expect(name("json")).toBe("dictamen-trazado-del-anexo-2026-12-02-0905.json");
    expect(name("charts")).toBe("graficas-trazado-del-anexo-2026-12-02-0905.zip");
    expect(name("all")).toBe("coaster-certifier-trazado-del-anexo-2026-12-02-0905.zip");
    expect(chartFileName("load", "Trazado del anexo", DATE)).toBe("grafica-load-trazado-del-anexo-2026-12-02-0905.png");
  });
});

describe("ZIP", () => {
  test("guarda texto y binarios y se vuelve a abrir", async () => {
    const zip = await zipFiles([
      { name: "a.txt", data: "hola, ñandú" },
      { name: "graficas/b.png", data: new Uint8Array([137, 80, 78, 71]) }
    ]);
    const files = unzipSync(zip);
    expect(Object.keys(files).sort()).toEqual(["a.txt", "graficas/b.png"]);
    expect(strFromU8(files["a.txt"])).toBe("hola, ñandú");
    expect([...files["graficas/b.png"]]).toEqual([137, 80, 78, 71]);
  });

  test("una data URL base64 vuelve a sus bytes", () => {
    expect([...dataUrlBytes("data:image/png;base64,iVBORw==")]).toEqual([137, 80, 78, 71]);
  });
});
