/**
 * Secciones del informe de certificación, como bloques de texto y tablas.
 * Cada función arma una sección a partir del resultado auditado; el
 * número se asigna al final, según cuáles correspondan.
 */
import { formatEnergy, formatNumber, formatScientific, formatSeconds, kmh } from "../../ui/format";
import { MAX_POSE_DRIFT_M } from "../../physics/index.js";
import { resultLines, elementRows, liftText, energyRows } from "../report-text";
import { designCheckText } from "../design-checks-text";
import { formatValue, valueDecimals, measuredDecimals } from "../value-format";
import { violationLimitText } from "../audit";
import { shownDecimals } from "../ui/slider-scale";
import { visibleGroups, type FieldDefinition } from "../field-definitions";
import type { AuditResult } from "../live-audit.svelte";
import { PASSENGER_MASS_STEP, type Passenger } from "../../game/passengers";
import type { SimulationConfig } from "../types";
import { rich, symbol, literal, type RichText } from "./rich";
import type { Block, Cell, Column, Section } from "./types";

export type Draft = Omit<Section, "number">;

/** Distancias y rapideces medidas: un decimal, como en la interfaz. */
const MEASURED_DECIMALS = 1;

const text = (value: string): Cell => ({ text: literal(value) });
const number = (value: number | null | undefined, digits = 2): Cell => ({ text: literal(formatNumber(value, digits)) });
const left = (label: string): Column => ({ label: rich(label) });
const right = (label: string): Column => ({ label: rich(label), align: "right" });
const missing = (label: string, span: number): Cell => ({ text: literal(label), tone: "muted", span });

export function resultSection({ verdict, report, final, config }: AuditResult): Draft {
  const lines = verdict.approved || !report.issues.length ? resultLines(verdict, final.distance, config) : report.issues.map(issue => `${issue.title}. ${issue.detail}`);
  const blocks: Block[] = [{ kind: "list", items: lines.map(rich) }];

  if (verdict.violations.length) {
    blocks.push({
      kind: "table",
      columns: [left("Condición"), right("Instante"), left("Tramo"), right("Posición s"), right("Valor"), right("Límite")],
      rows: verdict.violations.map(violation => [
        { text: rich(violation.condition), tone: "bad" },
        text(`${formatNumber(violation.time, measuredDecimals("s"))} s`),
        text(violation.section),
        text(`${formatNumber(violation.position, measuredDecimals("m"))} m`),
        text(`${formatNumber(violation.value, measuredDecimals(violation.unit))} ${violation.unit}`.trim()),
        text(`${violation.comparison} ${violationLimitText(violation)}`)
      ])
    });
  }

  return { id: "result", title: "Resultado", blocks };
}

export function chartsSection({ config }: AuditResult): Draft {
  const worst = config.trainCars > 1 ? " del carro más exigido" : "";
  return {
    id: "charts",
    title: "Gráficas",
    blocks: [
      { kind: "figure", chart: "load", caption: `Figura 1. Fuerza g${worst} en función del tiempo; la franja sombreada marca lo permitido.` },
      { kind: "figure", chart: "speed", caption: "Figura 2. Rapidez en función del tiempo." },
      { kind: "figure", chart: "energy", caption: "Figura 3. Energías en función del tiempo." }
    ]
  };
}

export function pointsSection({ verdict }: AuditResult): Draft {
  const columns = ["Punto", "Descripción", "s (m)", "t (s)", "v (m/s)", "v (km/h)", "n (g)", "N (N)", "y (m)"].map((label, index) => (index < 2 ? left(label) : right(label)));
  const rows = verdict.summary.criticalPoints.map(point => {
    const head = [text(point.label), text(point.name), number(point.distance)];
    if (!point.reached) return [...head, missing(point.role === "end" ? "No alcanzado (el tren se detuvo antes)" : "No alcanzado", 6)];
    return [...head, number(point.time, 3), number(point.speed), number(kmh(point.speed ?? 0), 0), number(point.load), number(point.normal, 0), number(point.height)];
  });
  return { id: "points", title: "Puntos de la pista", blocks: [{ kind: "table", columns, rows }] };
}

export function extremesSection({ verdict, config }: AuditResult): Draft {
  const summary = verdict.summary;
  const available = summary.initialEnergy + Math.max(0, summary.inputEnergy ?? 0) + (summary.chainEnergy ?? 0);
  const row = (label: string, value: string, detail: RichText | string): Cell[] => [text(label), text(value), { text: typeof detail === "string" ? literal(detail) : detail }];

  const rows = [
    row("Rapidez máxima", `${formatNumber(summary.maxSpeed.value)} m/s (${formatNumber(kmh(summary.maxSpeed.value), 0)} km/h)`, `${summary.maxSpeed.section} · t = ${formatNumber(summary.maxSpeed.time)} s`),
    row("Fuerza g máxima", `${formatNumber(summary.maxLoad.value)} g`, `${summary.maxLoad.section} · s = ${formatNumber(summary.maxLoad.distance)} m`),
    row("Fuerza g mínima", `${formatNumber(summary.minLoad.value)} g`, `${summary.minLoad.section} · s = ${formatNumber(summary.minLoad.distance)} m`),
    row("Fuerza normal mínima", `${formatNumber(summary.minNormal.value, 0)} N`, summary.minNormal.section),
    row("Fuerza normal máxima", `${formatNumber(summary.maxNormal.value, 0)} N`, summary.maxNormal.section),
    row("Aceleración tangencial máxima", `${formatNumber(summary.maxTangentialAcceleration.value)} m/s²`, summary.maxTangentialAcceleration.section),
    row("Aceleración normal máxima", `${formatNumber(summary.maxNormalAcceleration.value)} m/s²`, summary.maxNormalAcceleration.section),
    ...energyRows(summary, config.trainCars).map(energy => row(energy.label, energy.value, rich(energy.detail))),
    row(
      "Error máximo de balance",
      `${formatScientific(summary.maxBalanceError.value, 2)} J`,
      `${formatScientific(available > 0 ? (100 * summary.maxBalanceError.value) / available : 0, 2)} % de la energía disponible`
    ),
    row("Duración", formatSeconds(summary.duration), `${formatNumber(summary.samples, 0)} muestras`)
  ];

  return { id: "extremes", title: "Extremos del recorrido", blocks: [{ kind: "table", columns: [left("Magnitud"), right("Valor"), left("Dónde o cómo")], rows }] };
}

/** Frenado de E a F; solo si el tren llegó a la zona. */
export function brakingSection({ verdict, config }: AuditResult): Draft | null {
  const braking = verdict.summary.braking;
  if (!braking.reached) return null;

  const entry = (term: RichText | string, value: string) => ({ term: typeof term === "string" ? literal(term) : term, value: literal(value) });
  const items = [
    entry([{ text: "Rapidez de entrada " }, ...symbol("v_E")], `${formatNumber(braking.entrySpeed, MEASURED_DECIMALS)} m/s`),
    entry(
      "Distancia de detención",
      braking.stoppingDistance === null ? "no se detuvo dentro de la zona" : `${formatNumber(braking.stoppingDistance, MEASURED_DECIMALS)} m de ${formatValue("brakingLength", config.brakingLength)}`
    ),
    entry("Tiempo de frenado", braking.stoppingTime === null ? "—" : formatSeconds(braking.stoppingTime)),
    entry("Margen restante", braking.remainingLength === null ? "—" : `${formatNumber(braking.remainingLength, MEASURED_DECIMALS)} m`),
    entry("Fuerza de frenado", `${formatNumber(braking.brakeForce, 0)} N`),
    entry(rich("Impulso (m·v_E)"), `${formatNumber(braking.impulse, 0)} N·s`),
    entry(rich("Energía por disipar (½·m·v_E^2)"), formatEnergy(braking.energyToDissipate)),
    ...(config.brakeMode === "spring" ? [entry("Compresión máxima", `${formatNumber(braking.maxCompression, valueDecimals("maxCompression", config.maxCompression))} m de ${formatValue("maxCompression", config.maxCompression)}`)] : [])
  ];

  const system = config.brakeMode === "station" ? "Frenos en la recta final, de E a F." : "Resorte de tope al final de la vía.";
  return { id: "braking", title: "Frenado", blocks: [{ kind: "paragraph", text: literal(system) }, { kind: "definitions", items }] };
}

export function sectionsSection({ verdict }: AuditResult): Draft {
  const columns = [left("Tramo"), right("Inicio (m)"), right("Longitud (m)"), right("v entrada"), right("v salida"), right("n máx"), right("n mín"), right("N mín"), right("Duración"), right("Disipada")];
  const rows = verdict.summary.sections.map(part => {
    const head = [text(part.name), number(part.start, 1), number(part.length, 1)];
    if (!part.reached) return [...head, missing("No alcanzado", 7)];
    return [
      ...head,
      text(`${formatNumber(part.entrySpeed, MEASURED_DECIMALS)} m/s`),
      text(`${formatNumber(part.exitSpeed, MEASURED_DECIMALS)} m/s`),
      text(`${formatNumber(part.maxLoad)} g`),
      text(`${formatNumber(part.minLoad)} g`),
      text(`${formatNumber(part.minNormal, 0)} N`),
      text(`${formatNumber(part.duration, MEASURED_DECIMALS)} s`),
      text(formatEnergy(part.dissipated))
    ];
  });
  return { id: "sections", title: "Tramos", blocks: [{ kind: "table", columns, rows }] };
}

export function energySection({ report }: AuditResult): Draft {
  const rows = report.designChecks.map(check => {
    const words = designCheckText(check);
    const tone = check.ok ? "ok" : check.severity === "error" ? "bad" : "warn";
    const status = check.ok ? "Cumple" : check.severity === "error" ? "No cumple" : "Advertencia";
    return [{ text: literal(status), tone } as Cell, text(words.name), { text: rich(check.formula) }, { text: rich(words.detail) }];
  });
  return {
    id: "energy",
    title: "Condiciones de diseño",
    blocks: [
      {
        kind: "paragraph",
        text: literal(
          "Cotas de energía que el diseño debe cumplir aun sin pérdidas, y el radio mínimo de las curvas para el largo de los carros; la simulación con fricción decide el dictamen."
        )
      },
      { kind: "table", columns: [left("Estado"), left("Condición"), left("Fórmula"), left("Comparación")], rows }
    ]
  };
}

function fieldItem(field: FieldDefinition, config: SimulationConfig) {
  const value = formatValue(field.key, config[field.key]);
  return { term: [{ text: `${field.label} ` }, { text: "(" }, ...symbol(field.symbol), { text: ")" }] as RichText, value: literal(value) };
}

const plainItem = (term: string, value: string) => ({ term: literal(term), value: literal(value) });

function passengerList(passengers: readonly Passenger[]): string {
  if (!passengers.length) return "sin pasajeros";
  return passengers.map(passenger => `${passenger.name} (${formatNumber(passenger.mass, shownDecimals(passenger.mass, PASSENGER_MASS_STEP))} kg)`).join(", ");
}

export function parametersSection({ config }: AuditResult, passengers: readonly Passenger[]): Draft {
  const groups = new Map(visibleGroups(config).map(group => [group.id, group.fields.map(field => fieldItem(field, config))]));
  const elements = elementRows(config);

  const blocks: Block[] = [
    { kind: "subheading", text: "Trazado y elementos" },
    {
      kind: "definitions",
      items: [
        ...(groups.get("start") ?? []),
        { term: [{ text: "Ancho del trazado (" }, ...symbol("W"), { text: ")" }], value: literal(`${formatNumber(config.trackWidth, 1)} m`) },
        plainItem("Subida por cadena", liftText(config))
      ]
    },
    {
      kind: "table",
      columns: [left("Elemento"), right("x"), right("Altura"), left("Loop, colina o zona")],
      rows: elements.map((row, index) => [text(`${index + 1}. ${row.type}`), text(row.x), text(row.height), row.detail ? text(row.detail) : missing("—", 1)])
    },
    { kind: "subheading", text: "Tren y pasajeros" },
    {
      kind: "definitions",
      items: [
        { term: [{ text: "Masa total (" }, ...symbol("m"), { text: ")" }], value: literal(`${formatNumber(config.mass, 0)} kg`) },
        plainItem("Carros", config.trainCars > 1 ? `${config.trainCars}, a ${formatNumber(config.carSpacing, 2)} m entre centros` : "1 (masa puntual, como en el anexo)"),
        plainItem("Pasajeros", passengerList(passengers))
      ]
    },
    { kind: "subheading", text: "Frenado" },
    {
      kind: "definitions",
      items: [plainItem("Sistema", config.brakeMode === "station" ? "frenos en la recta final" : "resorte de tope"), ...(groups.get("braking") ?? [])]
    },
    { kind: "subheading", text: "Reglas" },
    {
      kind: "definitions",
      items: [plainItem("Contacto con la vía", config.contactModel === "strict" ? "siempre apoyado (N > 0)" : "ruedas anti-levantamiento"), ...(groups.get("criteria") ?? [])]
    },
    { kind: "subheading", text: "Simulación" },
    { kind: "definitions", items: groups.get("numeric") ?? [] }
  ];

  return { id: "parameters", title: "Parámetros", blocks };
}

/**
 * Cómo se dibuja el tren articulado y cuánto se aparta el dibujo del modelo.
 * La cota medida vale solo si cada carro cabe en todas las curvas.
 */
function trainDrawing(report: AuditResult["report"]): string {
  const drawing = "En el dibujo, cada carro se apoya en sus dos ejes y los carros se unen con barras de largo fijo; ";
  const tight = report.designChecks.find(check => check.id === "car-radius" && !check.ok);
  if (!tight) {
    return drawing + `esa pose rígida se aparta de la del modelo en pocos centímetros (hasta ${formatNumber(MAX_POSE_DRIFT_M * 100, 1)} cm en el último de 6 carros en la cima del loop del anexo).`;
  }

  return (
    drawing +
    `en ${tight.where}, una curva más cerrada que el carro (R = ${formatNumber(tight.actual, 2)} m frente a ${formatNumber(tight.limit, 2)} m mínimos), ` +
    "no hay pose rígida y se dibuja la más próxima, que allí puede apartarse más de la del modelo."
  );
}

export function methodSection({ config, report }: AuditResult): Draft {
  const train =
    config.trainCars > 1
      ? `Tren articulado de ${config.trainCars} carros unidos por enganches rígidos: cada carro es una masa puntual sobre la vía y los criterios se evalúan sobre el carro más exigido. ` +
        trainDrawing(report)
      : "El tren es una masa puntual m que recorre la vía, como en el anexo.";

  const items = [
    train,
    "La vía es rígida y está en un plano vertical: el tren no puede salirse de ella, y la fuerza normal N es la que la vía hace para mantenerlo en su curva.",
    `Fuerzas: el peso m·g, la normal N, el rozamiento μ·|N| contra el movimiento, la resistencia del aire ½·ρ·C_d·A·v^2 (ρ = ${formatNumber(config.airDensity, 1)} kg/m³), el empuje de los lanzadores y los frenos.`,
    `Integración numérica con Runge-Kutta de orden 4 y paso de hasta ${formatNumber(config.maxSubstep * 1000, 2)} ms; los eventos (paso por un punto, detención, incumplimiento) se ubican por bisección.`,
    "La fuerza g es n = N/(m·g), lo que siente un pasajero respecto de su peso. El diseño se aprueba si en todo instante cumple las reglas y el tren se detiene dentro de la zona de frenado.",
    "El balance de energía (cinética, potencial, disipada y aportada) se verifica en cada paso; su error máximo figura en «Extremos del recorrido».",
    "Fuera del modelo: vibraciones y flexión de la vía, el tamaño de los pasajeros y cualquier pérdida distinta del rozamiento y el aire."
  ];

  return { id: "method", title: "Método y supuestos", blocks: [{ kind: "list", items: items.map(rich) }] };
}
