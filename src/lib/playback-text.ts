/**
 * Textos de la reproducción del recorrido auditado (píldora y línea de tiempo).
 */
import { formatNumber } from "../ui/format";
import type { AuditStatus } from "./live-audit.svelte";

/** Decimales de los tiempos de la reproducción (s). */
const TIME_DIGITS = 1;

/** El cabezal y la duración, o por qué no hay recorrido que reproducir. */
export function timeLabel({ ready, auditStatus, time, duration }: { ready: boolean; auditStatus: AuditStatus; time: number; duration: number }): string {
  if (ready) return `t = ${formatNumber(time, TIME_DIGITS)} / ${formatNumber(duration, TIME_DIGITS)} s`;
  return auditStatus === "working" ? "Auditando…" : "Sin recorrido auditado";
}

/** Lo que lee un lector de pantalla en la línea de tiempo. */
export function timelineValueText(time: number, duration: number): string {
  return `${formatNumber(time, TIME_DIGITS)} s de ${formatNumber(duration, TIME_DIGITS)} s`;
}
