import { CONFIG_LIMITS } from "../physics/index.js";
import { MAX_LOOP_SHAPE } from "../physics/config.js";
import type { SimulationConfig } from "./types";
import type { AreaId } from "./audit";
import { formatNumber, kmh } from "../ui/format";

export type NumericKey = keyof typeof CONFIG_LIMITS;

export interface FieldDefinition {
  key: NumericKey;
  /** Símbolo del enunciado del proyecto (anexo). */
  symbol: string;
  label: string;
  unit: string;
  step: number;
  help: string;
  /** Devuelve verdadero cuando el campo aplica a la configuración dada. */
  visible?: (config: SimulationConfig) => boolean;
  /** Lectura calculada que acompaña al valor (equivalencias, umbrales). */
  hint?: (config: SimulationConfig) => string;
  /** Recorrido del slider: logarítmico para rangos de varios órdenes de magnitud. */
  scale?: "linear" | "log";
}

export interface FieldGroup {
  id: AreaId;
  title: string;
  /** Puntos del trazado que cubre el grupo, como en el lienzo. */
  points?: string;
  fields: FieldDefinition[];
  visible?: (config: SimulationConfig) => boolean;
}

export interface ChoiceOption<T extends string> {
  value: T;
  title: string;
  description: string;
}

const METRES_PER_FLOOR = 3;
/** Decimales de R (paso 0,25): el radio en la base se lee igual que R. */
const R_DECIMALS = 2;

const isStation = (config: SimulationConfig) => config.brakeMode === "station";
const isSpring = (config: SimulationConfig) => config.brakeMode === "spring";
const hasSafetyWheels = (config: SimulationConfig) => config.contactModel === "safety-wheels";

/** Sistemas de frenado disponibles al final del recorrido. */
export const BRAKE_OPTIONS: ChoiceOption<SimulationConfig["brakeMode"]>[] = [
  {
    value: "station",
    title: "Frenos en la recta final",
    description: "Frenan a ritmo constante entre E y F hasta detener el tren."
  },
  {
    value: "spring",
    title: "Resorte de tope",
    description: "Un resorte al final de la vía absorbe la energía al comprimirse."
  }
];

/** Reglas de contacto con la vía que exige la certificación. */
export const CONTACT_OPTIONS: ChoiceOption<SimulationConfig["contactModel"]>[] = [
  {
    value: "strict",
    title: "Siempre apoyado",
    description: "El tren debe empujar la vía en todo el recorrido (N > 0)."
  },
  {
    value: "safety-wheels",
    title: "Con ruedas anti-levantamiento",
    description: "Puede flotar sobre las crestas sin bajar de n_mín; en el loop se sigue exigiendo N > 0."
  }
];

/** Grupos de parámetros del panel de diseño, en el orden en que el tren los recorre. */
export const FIELD_GROUPS: FieldGroup[] = [
  {
    id: "start",
    title: "Salida",
    points: "Punto A",
    fields: [
      {
        key: "initialHeight",
        symbol: "H",
        label: "Altura de la cima inicial",
        unit: "m",
        step: 0.5,
        help: "Altura desde la que cae el tren. Fija la energía disponible para todo el recorrido.",
        hint: config => `≈ ${Math.max(1, Math.round(config.initialHeight / METRES_PER_FLOOR))} pisos de un edificio`
      },
      {
        key: "initialSpeed",
        symbol: "v₀",
        label: "Rapidez inicial en A",
        unit: "m/s",
        step: 0.1,
        help: "Rapidez con la que el tren pasa por la cima A. El anexo propone entre 0,5 y 5 m/s.",
        hint: config => (config.initialSpeed === 0 ? "Parte desde el reposo" : `${formatNumber(kmh(config.initialSpeed), 1)} km/h`)
      },
      {
        key: "friction",
        symbol: "μ",
        label: "Fricción (rodadura y aire)",
        unit: "",
        step: 0.001,
        help: "Coeficiente efectivo: la fricción vale f = μ·N y se opone al movimiento. Si el aire está en 0 (C_dA = 0), μ también lo representa; con aire, μ queda solo como rodadura.",
        hint: config =>
          config.friction === 0 ? "Sin pérdidas: caso ideal" : `Se opone con el ${formatNumber(100 * config.friction, 1)} % de la fuerza normal`
      },
      {
        key: "airDragArea",
        symbol: "C_dA",
        label: "Área de arrastre (aire)",
        unit: "m²",
        step: 0.1,
        help: "Resistencia del aire F = ½·ρ·C_dA·v², con ρ = 1,2 kg/m³: crece con el cuadrado de la rapidez. Un tren de varios carros ronda 2 a 4 m². En 0 no hay aire.",
        hint: config =>
          config.airDragArea === 0
            ? "Sin aire: μ representa todas las pérdidas"
            : `A 20 m/s el aire empuja con ${formatNumber((0.5 * config.airDensity * config.airDragArea * 400) / 1000, 2)} kN en contra`
      }
    ]
  },
  {
    id: "braking",
    title: "Frenado",
    points: "De E a F",
    fields: [
      {
        key: "brakingLength",
        symbol: "d_f",
        label: "Largo de frenado",
        unit: "m",
        step: 1,
        help: "Recta final entre E y F donde el tren debe quedar detenido."
      },
      {
        key: "brakeDeceleration",
        symbol: "a_f",
        label: "Desaceleración de frenado",
        unit: "m/s²",
        step: 0.1,
        help: "Desaceleración constante mientras frena. El anexo la limita a 1 g (9,81 m/s²) por comodidad.",
        visible: isStation,
        hint: config =>
          `≈ ${formatNumber(config.brakeDeceleration / config.gravity, 2)} g · pierde ${formatNumber(config.brakeDeceleration, 1)} m/s cada segundo`
      },
      {
        key: "springConstant",
        scale: "log",
        symbol: "k",
        label: "Rigidez del resorte",
        unit: "N/m",
        step: 100,
        help: "F = −k·x: cuanto más rígido, menos se comprime para absorber la misma energía.",
        visible: isSpring
      },
      {
        key: "springDamping",
        scale: "log",
        symbol: "c",
        label: "Amortiguamiento",
        unit: "N·s/m",
        step: 50,
        help: "Disipa energía con una fuerza −c·v. Con 0 el resorte devuelve toda la energía.",
        visible: isSpring,
        hint: config => (config.springDamping === 0 ? "Sin amortiguador: el tren rebota sin detenerse" : "Disipa la energía del rebote")
      },
      {
        key: "maxCompression",
        symbol: "x_máx",
        label: "Compresión máxima permitida",
        unit: "m",
        step: 0.1,
        help: "Cuánto se puede comprimir el resorte antes de considerarse un choque.",
        visible: isSpring
      }
    ]
  },
  {
    id: "criteria",
    title: "Reglas de certificación",
    fields: [
      {
        key: "maxLoad",
        symbol: "n_máx",
        label: "Fuerza g máxima permitida",
        unit: "g",
        step: 0.1,
        help: "Lo más fuerte que puede sentir un pasajero, n = N/(m·g). 1 g es estar sentado en reposo; el anexo fija +5 g."
      },
      {
        key: "maxLaunchAcceleration",
        symbol: "a_L",
        label: "Aceleración máxima de un lanzador",
        unit: "g",
        step: 0.1,
        help: "Lo más que puede empujar un lanzador hacia adelante, en g. Los lanzamientos reales rondan 1 a 1,5 g; por defecto 1,5 g."
      },
      {
        key: "minLoad",
        symbol: "n_mín",
        label: "Fuerza g mínima permitida",
        unit: "g",
        step: 0.1,
        help: "Con valores negativos el pasajero se separa del asiento y lo sujeta la barra. El anexo fija −1 g.",
        visible: hasSafetyWheels
      },
      {
        key: "minSpeed",
        symbol: "v_mín",
        label: "Rapidez mínima en subidas",
        unit: "m/s",
        step: 0.1,
        help: "Si al subir la rapidez cae por debajo de este valor, se considera que el tren se quedó sin impulso."
      }
    ]
  },
  {
    id: "numeric",
    title: "Precisión numérica",
    fields: [
      {
        key: "timeStep",
        scale: "log",
        symbol: "dt",
        label: "Intervalo entre muestras",
        unit: "s",
        step: 0.001,
        help: "Cada cuánto se guarda un estado para las gráficas y el CSV."
      },
      {
        key: "maxSubstep",
        scale: "log",
        symbol: "Δt",
        label: "Paso máximo de RK4",
        unit: "s",
        step: 0.0001,
        help: "El anexo propone 0,001 s. Pasos menores aumentan la precisión y el costo."
      },
      {
        key: "maxTime",
        symbol: "t_máx",
        label: "Tiempo máximo simulado",
        unit: "s",
        step: 5,
        help: "Si el tren sigue en movimiento al alcanzarlo, la simulación se detiene sin aprobar."
      }
    ]
  }
];

/**
 * Metadatos de los valores de un loop y de una colina. No forman un grupo
 * del panel: se editan en el panel de cada elemento (ElementPanel).
 */
const ELEMENT_FIELDS: FieldDefinition[] = [
  {
    key: "loopHeight",
    symbol: "h_L",
    label: "Altura del loop",
    unit: "m",
    step: 0.5,
    help: "Altura de la cima C sobre la entrada B."
  },
  {
    key: "loopTopRadius",
    symbol: "R",
    label: "Radio en la cima",
    unit: "m",
    step: 0.25,
    help: "Curvatura en C. Para no despegarse, el tren necesita v² ≥ g·R en la cima. Con R = h_L/2 el loop es circular; más chico, en forma de lágrima.",
    hint: config =>
      `Necesita ≥ ${formatNumber(Math.sqrt(config.gravity * config.loopTopRadius), 1)} m/s en la cima · radio en la base ${formatNumber(config.loopHeight - config.loopTopRadius, R_DECIMALS)} m`
  },
  {
    key: "hillHeight",
    symbol: "h_c",
    label: "Altura de la colina",
    unit: "m",
    step: 0.5,
    help: "Altura de la cresta D sobre el suelo. Para quitar la colina, usá «Borrar colina» en la barra sobre ella."
  },
  {
    key: "hillCrestRadius",
    symbol: "ρ_c",
    label: "Radio de la cresta",
    unit: "m",
    step: 1,
    help: "Curvatura en D: más chico = cresta más cerrada y más sensación de flotar. n_D = 1 − v_D²/(g·ρ_c).",
    hint: config => `Flota (0 g) si la cruza a más de ${formatNumber(Math.sqrt(config.gravity * config.hillCrestRadius), 1)} m/s`
  }
];

/** Grupos que aplican a la configuración, cada uno solo con sus campos visibles. */
export function visibleGroups(config: SimulationConfig): FieldGroup[] {
  return FIELD_GROUPS.filter(group => !group.visible || group.visible(config)).map(group => ({
    ...group,
    fields: group.fields.filter(field => !field.visible || field.visible(config))
  }));
}

/** Campos que aplican a la configuración, en el orden del panel. */
export function visibleFields(config: SimulationConfig): FieldDefinition[] {
  return visibleGroups(config).flatMap(group => group.fields);
}

/** Rango [mínimo, máximo] de un campo numérico. */
export function limitsOf(key: NumericKey): readonly [number, number] {
  const [min, max] = CONFIG_LIMITS[key];
  return [min, max];
}

/** Radio mínimo en la cima como fracción de la altura del loop (forma máxima de la lágrima). */
export const MIN_TOP_RADIUS_FRACTION = (1 - MAX_LOOP_SHAPE) / 2;

/**
 * Límites de un campo para el diseño actual: los de la configuración,
 * recortados por la forma del loop (2R ≤ h_L ≤ R/fracción mínima).
 */
export function fieldLimits(key: NumericKey, config: SimulationConfig): [number, number] {
  let [min, max] = limitsOf(key);

  if (key === "loopHeight") {
    min = Math.max(min, 2 * config.loopTopRadius);
    max = Math.min(max, config.loopTopRadius / MIN_TOP_RADIUS_FRACTION);
  } else if (key === "loopTopRadius") {
    min = Math.max(min, MIN_TOP_RADIUS_FRACTION * config.loopHeight);
    max = Math.min(max, config.loopHeight / 2);
  }

  return [min, max];
}

/** Definición de un campo por su clave de configuración. */
export function fieldByKey(key: string): FieldDefinition | undefined {
  for (const group of FIELD_GROUPS) {
    const field = group.fields.find(candidate => candidate.key === key);
    if (field) return field;
  }

  return ELEMENT_FIELDS.find(candidate => candidate.key === key);
}

/**
 * Traduce un error de validación de la librería a un mensaje con la
 * etiqueta del campo y su unidad, en lugar de la clave interna.
 */
export function friendlyConfigMessage(field: string, message: string): string {
  const definition = fieldByKey(field);

  if (!definition || !message.startsWith(`${field}:`)) return message;

  const decimal = (value: string) => value.replace(".", ",");
  const rest = message
    .slice(field.length + 1)
    .trim()
    .replace(/entre (\S+) y (\S+?)\.$/, (_, min: string, max: string) =>
      `entre ${decimal(min)} y ${decimal(max)}${definition.unit ? ` ${definition.unit}` : ""}.`
    );

  return `${definition.label}: ${rest}`;
}
