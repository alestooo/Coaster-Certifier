/**
 * Metadatos de los valores propios de un elemento del trazado (los de loop y
 * colina vienen de field-definitions): los usan el panel del elemento y los
 * renglones de las correcciones (mismo símbolo y mismos decimales).
 */
export interface ElementValue {
  label: string;
  symbol: string;
  unit: string;
  step: number;
  scale?: "log";
  help: string;
}

export const POSITION: ElementValue = { label: "Posición horizontal", symbol: "x", unit: "m", step: 0.5, help: "Distancia horizontal desde A." };

export const HEIGHT: ElementValue = { label: "Altura", symbol: "y", unit: "m", step: 0.5, help: "Altura del punto sobre el suelo. Un valle es un punto en 0 m." };

/** Valores de un lanzador y de unos frenos de ajuste. */
export const LENGTH: ElementValue = { label: "Largo", symbol: "L", unit: "m", step: 0.5, help: "Largo de la recta horizontal donde actúa." };

export const POWER: ElementValue = {
  label: "Potencia",
  symbol: "P",
  unit: "kW",
  step: 5,
  scale: "log",
  help: "Potencia de los motores lineales (LSM). Empuja con F = min(m·a_máx, P/v): fuerza constante a baja rapidez y potencia constante después."
};

export const ACCELERATION: ElementValue = {
  label: "Aceleración máxima",
  symbol: "a_máx",
  unit: "m/s²",
  step: 0.1,
  help: "Lo más que empuja: m·a_máx. La regla de «Reglas» limita la aceleración que sienten los pasajeros (1,5 g por defecto)."
};

export const DAMPING: ElementValue = {
  label: "Coeficiente c",
  symbol: "c",
  unit: "N·s/m",
  step: 5,
  scale: "log",
  help: "Frenos por corrientes parásitas: F = −c·v. Frenan más cuanto más rápido va el tren, sin rozamiento ni desgaste. Con varios carros, c es por carro: sin fricción ni pendiente le quitan Δv = N·c·L/m."
};

export const END: ElementValue = {
  label: "Posición de E",
  symbol: "x_E",
  unit: "m",
  step: 0.5,
  help: "Dónde empieza la zona de frenado. Moverla cambia solo la recta final: el resto del trazado queda igual."
};
