/**
 * Arma el informe de certificación a partir del último resultado auditado.
 * Es una función pura: la hoja en pantalla, el PDF y la página web lo leen
 * igual, así que lo que se ve es lo que se descarga.
 */
import { formatNumber, formatSigned, formatSpeed } from "../../ui/format";
import { brakingCard } from "../braking-card";
import type { Tone as AuditTone } from "../audit";
import type { AuditResult } from "../live-audit.svelte";
import type { Passenger } from "../../game/passengers";
import type { SimulationConfig } from "../types";
import { literal } from "./rich";
import type { Kpi, ReportDocument, Tone } from "./types";
import {
  brakingSection,
  chartsSection,
  energySection,
  extremesSection,
  methodSection,
  parametersSection,
  pointsSection,
  resultSection,
  sectionsSection,
  type Draft
} from "./sections";

export interface ReportInput {
  result: AuditResult;
  passengers: readonly Passenger[];
  design: string;
  issuedAt: Date;
}

export const REPORT_TITLE = "Informe de certificación";
export const REPORT_AUTHORS = "Coaster-Certifier — Grupo A, Física I (FUN-18), Universidad CENFOTEC";

const MONTHS = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];

/** «2 de diciembre de 2026, 12:23», en hora local. */
export function issuedText(date: Date): string {
  const time = `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
  return `${date.getDate()} de ${MONTHS[date.getMonth()]} de ${date.getFullYear()}, ${time}`;
}

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

/** Un límite de la regla: «5», «4,5» o «4,25». */
function limit(value: number): string {
  const digits = Number.isInteger(value) ? 0 : Number.isInteger(value * 10) ? 1 : 2;
  return formatNumber(value, digits);
}

function criteriaText(config: SimulationConfig): string {
  return config.contactModel === "strict"
    ? `fuerza g mayor que 0 g y hasta ${limit(config.maxLoad)} g · siempre apoyado`
    : `fuerza g entre ${limit(config.minLoad)} y ${limit(config.maxLoad)} g · ruedas anti-levantamiento`;
}

function trainText(config: SimulationConfig, passengers: readonly Passenger[]): string {
  const riders = passengers.length ? plural(passengers.length, "pasajero", "pasajeros") : "sin pasajeros";
  return `${plural(config.trainCars, "carro", "carros")} · ${riders}`;
}

const tone = (value: AuditTone): Tone => (value === "info" ? "neutral" : value);

function kpis({ report, config, verdict, final }: AuditResult): Kpi[] {
  const braking = brakingCard(report.braking, final.status);
  const speed = formatSpeed(report.maxSpeed.value);
  const minRule = config.contactModel === "strict" ? "límite > 0 g (siempre apoyado)" : `límite ${formatSigned(report.minG.limit, 1)} g`;

  return [
    { label: "Fuerza g máxima", value: `${formatNumber(report.maxG.value, 2)} g`, detail: `límite ${formatNumber(report.maxG.limit, 1)} g · en ${report.maxG.section}`, tone: tone(report.maxG.tone) },
    { label: "Fuerza g mínima", value: `${formatNumber(report.minG.value, 2)} g`, detail: `${minRule} · en ${report.minG.section}`, tone: tone(report.minG.tone) },
    { label: "Rapidez máxima", value: speed.main, detail: `${speed.secondary} · en ${report.maxSpeed.section}`, tone: "neutral" },
    { label: "Frenado", value: braking.value, detail: braking.note, tone: tone(braking.tone) },
    { label: "Duración", value: `${formatNumber(verdict.summary.duration, 1)} s`, detail: "del recorrido simulado", tone: "neutral" }
  ];
}

export function buildReport({ result, passengers, design, issuedAt }: ReportInput): ReportDocument {
  const { config, verdict, report } = result;
  const drafts: (Draft | null)[] = [
    resultSection(result),
    chartsSection(result),
    pointsSection(result),
    extremesSection(result),
    brakingSection(result),
    sectionsSection(result),
    energySection(result),
    parametersSection(result, passengers),
    methodSection(result)
  ];

  return {
    title: REPORT_TITLE,
    design,
    verdict: { approved: verdict.approved, label: verdict.approved ? "APROBADO" : "RECHAZADO", headline: report.headline },
    meta: [
      { label: "Diseño", value: literal(design) },
      { label: "Emitido", value: literal(issuedText(issuedAt)) },
      { label: "Tren", value: literal(trainText(config, passengers)) },
      { label: "Masa total", value: literal(`${formatNumber(config.mass, 0)} kg`) },
      { label: "Criterios", value: literal(criteriaText(config)) },
      { label: "Elaborado con", value: literal(REPORT_AUTHORS) }
    ],
    kpis: kpis(result),
    sections: drafts.filter((draft): draft is Draft => draft !== null).map((draft, index) => ({ ...draft, number: index + 1 })),
    footer: `Coaster-Certifier · ${REPORT_TITLE} · ${design}`,
    issuedAt
  };
}
