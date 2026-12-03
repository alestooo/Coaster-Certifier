import { describe, test, expect } from "vitest";
import { verdictNoticeKey, verdictChange, settledVerdictText } from "../src/lib/verdict-notice.ts";
import { changeLines } from "../src/lib/fix-text.ts";

const approved = { approved: true, title: "Aprobado" };
const highG = { approved: false, title: "Rechazado: fuerza g demasiado alta" };
const noStop = { approved: false, title: "Rechazado: no se detiene a tiempo" };

describe("Aviso del dictamen (retoques: el botón dice una palabra y el motivo va a un aviso)", () => {
  test("la clave es el motivo del rechazo; aprobado no tiene clave", () => {
    expect(verdictNoticeKey(approved)).toBeNull();
    expect(verdictNoticeKey(highG)).toBe("Rechazado: fuerza g demasiado alta");
  });

  test("avisa cuando aparece un rechazo o cambia su motivo", () => {
    expect(verdictChange(null, verdictNoticeKey(highG))).toBe("rejected");
    expect(verdictChange(verdictNoticeKey(highG), verdictNoticeKey(noStop))).toBe("rejected");
  });

  test("al abrir el taller avisa un rechazo, pero no un aprobado", () => {
    expect(verdictChange(undefined, verdictNoticeKey(highG))).toBe("rejected");
    expect(verdictChange(undefined, verdictNoticeKey(approved))).toBeNull();
  });

  test("avisa cuando un rechazado pasa a aprobado", () => {
    expect(verdictChange(verdictNoticeKey(highG), verdictNoticeKey(approved))).toBe("approved");
  });

  test("no avisa si el motivo es el mismo ni si sigue aprobado", () => {
    expect(verdictChange(verdictNoticeKey(highG), verdictNoticeKey(highG))).toBeNull();
    expect(verdictChange(null, null)).toBeNull();
  });
});

describe("Qué se aplicó (renglones del aviso)", () => {
  const change = (label, before, after, unit = "m", key = "initialHeight") => ({ key, label, unit, before, after });

  test("cada cambio es un renglón con nombre, antes y después, con los decimales del campo", () => {
    expect(changeLines([change("Altura inicial", 30, 33.5)])).toEqual(["Altura de la cima inicial: 30,0 → 33,5 m"]);
  });

  test("con más de dos cambios, muestra dos y cuenta el resto", () => {
    const changes = [change("Altura inicial", 30, 33.5), change("Altura inicial", 30, 31), change("Altura inicial", 30, 32), change("Altura inicial", 30, 34)];

    expect(changeLines(changes)).toEqual(["Altura de la cima inicial: 30,0 → 33,5 m", "Altura de la cima inicial: 30,0 → 31,0 m", "y 2 cambios más"]);
    expect(changeLines(changes.slice(0, 3)).at(-1)).toBe("y 1 cambio más");
  });

  test("sin cambios, no hay renglones", () => {
    expect(changeLines([])).toEqual([]);
  });
});

describe("Avisos de descarga: título y detalle", () => {
  test("la primera oración es el título y el resto, el detalle", async () => {
    const { noticeParts } = await import("../src/components/lab/download-notice.ts");

    expect(noticeParts("No se pudo generar el PDF. Revisá la conexión y volvé a intentar.")).toEqual({
      title: "No se pudo generar el PDF.",
      detail: ["Revisá la conexión y volvé a intentar."]
    });
    expect(noticeParts("No se pudo descargar la gráfica «Rapidez».")).toEqual({ title: "No se pudo descargar la gráfica «Rapidez».", detail: [] });
  });
});

describe("Lo que dice la región viva del dictamen (revisión final)", () => {
  test("mientras se audita, sigue diciendo el último dictamen: si no cambia, no se vuelve a anunciar", () => {
    expect(settledVerdictText("Aprobado", { kind: "idle", text: "Auditando…" })).toBe("Aprobado");
  });

  test("un dictamen nuevo, o un valor inválido, reemplaza lo dicho", () => {
    expect(settledVerdictText("Aprobado", { kind: "bad", text: "Rechazado: fuerza g demasiado alta" })).toBe("Rechazado: fuerza g demasiado alta");
    expect(settledVerdictText("Aprobado", { kind: "warn", text: "Valor fuera de rango" })).toBe("Valor fuera de rango");
  });

  test("antes del primer dictamen no dice nada", () => {
    expect(settledVerdictText("", { kind: "idle", text: "Auditando…" })).toBe("");
  });
});
