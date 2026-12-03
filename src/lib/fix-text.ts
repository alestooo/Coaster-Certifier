/**
 * Textos de las correcciones verificadas: título, cambio y porqué físico.
 * Los porqués son los mismos que mostraba el diálogo de diagnóstico.
 */
import { fieldByKey } from "./field-definitions";
import { POWER, ACCELERATION, DAMPING, END } from "./element-values";
import { decimalsFor } from "./ui/slider-scale";
import { formatNumber } from "../ui/format";
import type { SimulationConfig } from "./types";

export interface FixChange {
  key: string;
  /** Índice del elemento del trazado que cambia (loop, colina…). */
  element?: number;
  label: string;
  unit: string;
  before: number | null;
  after: number | null;
}

export interface FixOption {
  config: SimulationConfig;
  changes: FixChange[];
  /** Instante de la llegada detenida (s). */
  time: number;
  maxLoad: number;
  minLoad: number;
  /** Verdadero si la alternativa se calculó con la física del fallo antes de comprobarla. */
  targeted?: boolean;
}

/**
 * Cambios de elementos o del trazado sin definición de campo: el símbolo y el
 * paso con que los muestra su panel. El ancho del trazado es la x del final
 * (no la posición de E, que está 8 m antes).
 */
const CHANGE_FIELDS: Record<string, { symbol: string; step: number }> = {
  boosterPower: POWER,
  boosterAcceleration: ACCELERATION,
  trimDamping: DAMPING,
  trackWidth: { symbol: "W", step: END.step }
};

/** Decimales si no se conoce el paso del valor. */
const FALLBACK_DECIMALS = 2;

function labelOf(change: FixChange): string {
  // Un cambio de un elemento trae su propio nombre («Radio en la cima del loop 2»).
  if (change.element !== undefined) return change.label;
  return fieldByKey(change.key)?.label ?? change.label;
}

/** Símbolo del parámetro cambiado (h_L, d_f…) o, si no tiene, su nombre. */
function symbolOf(change: FixChange): string {
  return fieldByKey(change.key)?.symbol ?? CHANGE_FIELDS[change.key]?.symbol ?? change.label;
}

/** Decimales del paso del campo, como en su panel (H 0,5 → 1; R 0,25 → 2). */
export function changeDecimals(change: FixChange): number {
  const step = fieldByKey(change.key)?.step ?? CHANGE_FIELDS[change.key]?.step;
  return step === undefined ? FALLBACK_DECIMALS : decimalsFor(step);
}

/** «a, b y c». */
function listOf(items: string[]): string {
  return items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} y ${items.at(-1)}`;
}

/** «Aumentar altura del loop», «Reducir …» o, con varios cambios, «Cambiar altura del loop y largo de frenado». */
export function fixTitle(option: Pick<FixOption, "changes">): string {
  if (option.changes.length > 1) return `Cambiar ${listOf(option.changes.map(change => lowerFirst(labelOf(change))))}`;

  const change = option.changes[0];

  if (!change) return "Ajustar el trazado";
  if (change.key === "customPoints") return "Suavizar las alturas interiores";

  const action = Number(change.after) > Number(change.before) ? "Aumentar" : "Reducir";
  return `${action} ${labelOf(change).toLowerCase()}`;
}

/** Primera letra en minúscula (dentro de una frase). */
function lowerFirst(text: string): string {
  return text.charAt(0).toLowerCase() + text.slice(1);
}

/** Nombre del parámetro cambiado («Altura del loop»), el que se lee en voz alta. */
export function changeLabel(change: FixChange): string {
  return labelOf(change);
}

/** Símbolo del parámetro cambiado («h_L»), para dibujarlo con subíndice. */
export function changeSymbol(change: FixChange): string {
  return symbolOf(change);
}

/** Valores antes y después con unidad y los decimales del campo («21,5 → 24,0 m»). */
export function changeValues(change: FixChange): string {
  if (change.before === null || change.after === null) return change.label;
  const digits = changeDecimals(change);
  const unit = change.unit ? ` ${change.unit}` : "";
  return `${formatNumber(change.before, digits)} → ${formatNumber(change.after, digits)}${unit}`;
}

/** Tooltip de un renglón: el nombre completo y el porqué físico. */
export function changeTooltip(change: FixChange): string {
  return `${labelOf(change)}. ${changeReason(change)}`;
}

export function changeReason(change: FixChange): string {
  const increasing =
    Number(change.after) > Number(change.before);

  switch (change.key) {
    case "initialHeight":
      return increasing
        ? "Aporta más energía para superar subidas y mantener el contacto."
        : "Reduce la energía inicial y la rapidez, lo que puede disminuir la fuerza g y la exigencia del frenado.";

    case "initialSpeed":
      return increasing
        ? "Aporta energía cinética inicial adicional al salir de la cadena."
        : "Reduce la energía con la que el tren inicia el descenso.";

    case "trackWidth":
      return increasing
        ? "Distribuye los cambios de altura sobre más distancia y suaviza las curvas del perfil."
        : "Acorta el trazado, modifica la pendiente y reduce la distancia expuesta a la fricción.";

    case "friction":
      return increasing
        ? "Disipa más energía durante el recorrido y reduce la energía de llegada."
        : "Conserva más energía para superar subidas y alcanzar la zona final.";

    case "loopHeight":
      return increasing
        ? "Un loop más alto exige más energía pero abre la base (R_B = h_L − R) y reduce la fuerza g en B."
        : "Un loop más bajo necesita menos energía para mantener el contacto en la cima C.";

    case "loopTopRadius":
      return increasing
        ? "Un radio mayor en la cima reduce la fuerza g en C, pero exige más energía (H ≥ h_L + R/2) y cierra la base."
        : "Un radio menor en la cima abre la base del loop en lágrima (menos g en B) y pide menos altura.";

    case "hillHeight":
      return increasing
        ? "Una colina más alta llega a la cresta con menos rapidez y aumenta la fuerza g mínima."
        : "Una colina más baja se supera con menos energía.";

    case "hillCrestRadius":
      return increasing
        ? "Una cresta más abierta reduce la aceleración normal y evita la sensación de ingravidez (n_D = 1 − v²/(g·ρ_c))."
        : "Una cresta más cerrada aumenta la sensación de flotar; el motor comprobó que sigue dentro del límite.";

    case "brakingLength":
      return increasing
        ? "Da más espacio al tren para detenerse antes del final (punto F)."
        : "Ajusta el espacio de frenado; el motor comprobó que sigue siendo suficiente.";

    case "brakeDeceleration":
      return increasing
        ? "Aumenta la fuerza de los frenos y reduce la distancia de detención."
        : "Reduce la intensidad del frenado; el motor comprobó que alcanza la distancia disponible.";

    case "springConstant":
      return increasing
        ? "Un resorte más rígido necesita menos compresión para almacenar la misma energía."
        : "Un resorte menos rígido cambia la compresión y la respuesta del rebote.";

    case "springDamping":
      return "Un amortiguador viscoso disipa la energía almacenada en el resorte y evita el rebote indefinido.";

    case "maxCompression":
      return increasing
        ? "Permite mayor recorrido de compresión sin exceder el espacio de frenado."
        : "Ajusta el límite de compresión; el movimiento comprobado permanece dentro de él.";

    default:
      return (
        "Suaviza las alturas interiores y modifica las curvas " +
        "sin cambiar el inicio ni la zona de frenado."
      );
  }
}
