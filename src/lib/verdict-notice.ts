/**
 * Cuándo el cambio de dictamen merece un aviso. El botón del dictamen dice
 * una palabra («Aprobado», «Rechazado»); el motivo de un rechazo va a un aviso
 * cuando aparece o cambia, y no cada vez que se vuelve a auditar lo mismo.
 */

interface VerdictLike {
  approved: boolean;
  title: string;
}

/** Lo que se avisa: un rechazo (nuevo o con otro motivo) o que volvió a aprobar. */
export type VerdictChange = "rejected" | "approved";

/** Clave del rechazo («Rechazado: fuerza g demasiado alta»), o null si aprueba. */
export function verdictNoticeKey(report: VerdictLike): string | null {
  return report.approved ? null : report.title;
}

/**
 * Compara la clave anterior con la nueva. `undefined` es «todavía no hubo
 * dictamen» (recién abierto el taller): ahí solo se avisa un rechazo.
 */
export function verdictChange(previous: string | null | undefined, next: string | null): VerdictChange | null {
  if (next !== null) return next === previous ? null : "rejected";
  return typeof previous === "string" ? "approved" : null;
}
