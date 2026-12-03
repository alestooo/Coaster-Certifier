/**
 * «1. Resultado» del informe, en el español de la interfaz (coma decimal).
 *
 * La librería arma frases propias con punto decimal para el script headless;
 * acá se escriben a partir de los mismos datos con `formatNumber`.
 */
import { formatEnergy, formatNumber } from "../ui/format";
import { formatValue, formatStepped } from "./value-format";
import { LENGTH, POWER, ACCELERATION, DAMPING } from "./element-values";
import { liftMetrics, resolveConfig, SCENARIOS } from "../physics/index.js";
import { mapName, mapTemplate } from "../game/maps";
import type { SimulationConfig, Verdict } from "./types";
import { designKey } from "./design-key";


/**
 * La regla de fuerza g con la que se juzgó, igual que el motor: «siempre apoyado»
 * exige N > 0 (no usa n_mín); con ruedas anti-levantamiento vale el intervalo.
 */
function loadRule(config: SimulationConfig): string {
  return config.contactModel === "strict"
    ? `mayor que 0 g (siempre apoyado) y hasta ${formatValue("maxLoad", config.maxLoad)}`
    : `entre ${formatValue("minLoad", config.minLoad, "")} y ${formatValue("maxLoad", config.maxLoad)}`;
}

/** Nombre de un carro del tren para los textos (el delantero es el carro 1). */
export function carLabel(car: number): string {
  return `carro ${car + 1}`;
}

export function resultLines(verdict: Verdict, finalDistance: number, config: SimulationConfig): string[] {
  if (verdict.approved) {
    const { maxLoad, minLoad, minNormal } = verdict.summary;
    return [
      `El tren completó el recorrido y quedó detenido a ${formatNumber(finalDistance, 1)} m, dentro de la zona de frenado.`,
      `Fuerza g máxima ${formatNumber(maxLoad.value, 2)} g y mínima ${formatNumber(minLoad.value, 2)} g, ${loadRule(config)}.`,
      `Fuerza normal mínima ${formatNumber(minNormal.value, 0)} N, en ${minNormal.section}.`
    ];
  }

  return verdict.violations.map(
    violation =>
      `${violation.condition}: ${formatNumber(violation.value, 3)} ${violation.unit} ` +
      `(límite ${violation.comparison} ${formatNumber(violation.limit, 3)} ${violation.unit}) ` +
      `en ${violation.section}${violation.car === undefined ? "" : ` (${carLabel(violation.car)})`}, ` +
      `s = ${formatNumber(violation.position, 2)} m, t = ${formatNumber(violation.time, 3)} s.`
  );
}

export interface ElementRow {
  type: string;
  x: string;
  height: string;
  /** Loop o colina, en palabras (sin símbolos con guion bajo). */
  detail: string;
}


/** La potencia del lanzador se edita en kW (la física la usa en W). */
const W_PER_KW = 1000;

const metres = (value: number) => `${formatNumber(value, 1)} m`;

/** Filas de la tabla de elementos del informe: tipo, x, altura y su loop o colina. */
export function elementRows(config: SimulationConfig): ElementRow[] {
  return config.track.map(element => {
    switch (element.type) {
      case "start":
        return { type: "Inicio A", x: metres(0), height: metres(config.initialHeight), detail: "" };
      case "point":
        return {
          type: "Punto",
          x: metres(element.x),
          height: metres(element.y),
          detail: element.loop ? `loop de ${formatValue("loopHeight", element.loop.height)} · radio en la cima ${formatValue("loopTopRadius", element.loop.topRadius)}` : ""
        };
      case "hill":
        return { type: "Colina", x: metres(element.x), height: metres(element.height), detail: `radio de la cresta ${formatValue("hillCrestRadius", element.crestRadius)}` };
      case "end":
        return { type: "Final", x: metres(element.x), height: metres(0), detail: "" };
      case "booster":
        return {
          type: "Lanzador",
          x: metres(element.x),
          height: metres(element.y),
          detail: `${formatStepped(element.length, LENGTH)} de largo · ${formatStepped(element.power / W_PER_KW, POWER)} · hasta ${formatStepped(element.maxAcceleration, ACCELERATION)}`
        };
      case "trim":
        return { type: "Frenos de ajuste", x: metres(element.x), height: metres(element.y), detail: `${formatStepped(element.length, LENGTH)} de largo · c = ${formatStepped(element.damping, DAMPING)}` };
    }
  });
}

/** La subida de A, si la tiene. */
function liftOf(config: SimulationConfig) {
  const start = config.track[0];
  return start?.type === "start" ? start.lift : undefined;
}

/**
 * Lo calculado de la subida (largo, tiempo, motor y energía), para «Salida»:
 * el ángulo, la cadena y η ya se leen en sus campos. Null sin subida.
 */
export function liftReading(config: SimulationConfig): string | null {
  const metrics = liftMetrics(config);
  if (!metrics || !liftOf(config)) return null;
  return `${formatNumber(metrics.length, 1)} m de subida (${formatNumber(metrics.time, 1)} s) · motor de ${formatNumber(metrics.power / W_PER_KW, 1)} kW · ${formatEnergy(metrics.energy)}`;
}

/** La subida por cadena en una línea para el informe: ángulo, cadena y η, y lo calculado; o «sin subida». */
export function liftText(config: SimulationConfig): string {
  const lift = liftOf(config);
  const reading = liftReading(config);
  if (!lift || !reading) {
    const launched = config.track.some(element => element.type === "booster");
    return launched ? "Sin subida por cadena (montaña rusa lanzada)" : "Sin subida por cadena";
  }

  const degrees = (lift.angle * 180) / Math.PI;
  return `${formatNumber(degrees, 1)}° · cadena a ${formatNumber(lift.chainSpeed, 1)} m/s · η = ${formatNumber(lift.efficiency * 100, 0)} % · ${reading}`;
}

export interface EnergyRow {
  label: string;
  value: string;
  detail: string;
}

/**
 * Filas de energía del informe: la inicial, la de entrada de los lanzadores
 * (si hubo) y la disipada y el error de balance como fracción de la energía
 * disponible E₀ + W_entrada. El detalle usa la marca de subíndices de
 * `rich()` (`W_entrada`, `h_{cm}`); solo caracteres que tiene la fuente del PDF.
 */
export function energyRows(summary: Verdict["summary"], trainCars = 1): EnergyRow[] {
  const input = Math.max(0, summary.inputEnergy ?? 0);
  const chain = summary.chainEnergy ?? 0;
  const available = summary.initialEnergy + input + chain;
  const base = input + chain !== 0 ? "de la disponible (E₀ + W_entrada)" : "de la inicial";
  const share = (value: number) => (available > 0 ? (100 * value) / available : 0);

  return [
    {
      label: "Energía inicial",
      value: formatEnergy(summary.initialEnergy),
      detail: trainCars > 1 ? "m·g·h_{cm} + ½·m·v₀² (h_{cm}: altura del centro de masa al salir)" : "m·g·H + ½·m·v₀²"
    },
    ...(input > 0 ? [{ label: "Energía de entrada (lanzadores)", value: formatEnergy(input), detail: "W_entrada = ∫F_lanzador·v dt" }] : []),
    ...(chain !== 0 ? [{ label: "Trabajo de la cadena (carros en la subida)", value: formatEnergy(chain), detail: "la cadena sostiene al tren a v_c mientras tiene carros" }] : []),
    { label: "Energía disipada", value: formatEnergy(summary.dissipatedEnergy), detail: `${formatNumber(share(summary.dissipatedEnergy), 1)} % ${base}` }
  ];
}

/** Elementos de un diseño, para compararlos; null si la entrada no es válida. */
function trackKey(input: Parameters<typeof resolveConfig>[0]): string | null {
  try {
    return designKey(resolveConfig(input).track);
  } catch {
    return null;
  }
}

/**
 * Nombre del diseño para el informe y las descargas: el del trazado si sus
 * elementos son los de la plantilla, el del escenario de referencia si es uno
 * sin tocar, o «Diseño basado en …» si se editaron.
 */
export function designName(config: SimulationConfig): string {
  const base = mapName(config.mapId);
  const key = designKey(config.track);
  if (trackKey(mapTemplate(config.mapId)) === key) return base;

  const scenario = SCENARIOS.find(item => item.config.mapId === config.mapId && trackKey(item.config) === key);
  return scenario ? scenario.title : `Diseño basado en «${base}»`;
}

