/**
 * «Modelo» de la Guía: una tarjeta por idea, con una o dos oraciones y su
 * fórmulas. Texto y fórmulas van con la marca de `rich()` (`_` subíndice,
 * `^` superíndice), para mostrar subíndices reales.
 */

/** Las tarjetas de «Modelo», en orden; cada una tiene su ícono en la Guía. */
export type ModelCardId = "train" | "forces" | "motion" | "load" | "integration" | "elements" | "energy" | "optimization" | "validation";

export interface ModelCard {
  id: ModelCardId;
  title: string;
  text: string;
  /** Cada fórmula en su renglón si no entran juntas. */
  formulas: readonly string[];
}

export const MODEL_CARDS: readonly ModelCard[] = Object.freeze([
  {
    id: "train",
    title: "El tren",
    text: "Una partícula, como en el anexo, o con más de un carro, un tren articulado: carros rígidos sobre la vía, cada uno con su peso, su normal y su fuerza g. Los criterios miran el peor carro; los asientos vacíos suman la masa del carro, y de cada pasajero solo cuenta su masa (el aspecto no cambia la física).",
    formulas: ["s_i = s − i·d", "m_i = m/N_{carros}"]
  },
  {
    id: "forces",
    title: "Fuerzas",
    text: "Sobre el carro actúan el peso, la normal de la vía, la rodadura y el aire. La vía es rígida y está en un plano vertical, con gravedad uniforme.",
    formulas: ["f = μ·|N|", "F_{aire} = ½·ρ·C_d·A·v²"]
  },
  {
    id: "motion",
    title: "Ecuación de movimiento",
    text: "A lo largo de la vía, la rapidez cambia con la gravedad, la rodadura, el aire, los frenos, los lanzadores y el resorte. Cada fuerza va con su tamaño: con el tren avanzando, el lanzador empuja y las demás frenan.",
    formulas: ["m·dv/dt = −m·g·sin θ − f − F_{aire} − F_{freno} − F_{ajuste} − F_{resorte} + F_{lanzador}"]
  },
  {
    id: "load",
    title: "Fuerza g",
    text: "La normal sale de la curvatura κ y la rapidez; la fuerza g es lo que siente el pasajero, y 1 g es estar sentado en reposo.",
    formulas: ["N = m·(g·cos θ + κ·v²)", "n = N/(m·g)", "n_{mín} ≤ n ≤ n_{máx}"]
  },
  {
    id: "integration",
    title: "Integración numérica",
    text: "Runge–Kutta 4 en pasos de hasta 1 ms; la bisección ubica los puntos de retorno, la entrada al frenado y los bordes de lanzadores y frenos. Si la fricción detiene al tren dentro de un paso, ese tramo se resuelve en forma cerrada.",
    formulas: ["Δt ≤ 1 ms", "RK4"]
  },
  {
    id: "elements",
    title: "Elementos de la pista",
    text: "Loop en lágrima (altura h_L, radio R en la cima), colina (altura h_c, radio de la cresta ρ_c), lanzador LSM y frenos de ajuste por corrientes parásitas (c por carro en el tren articulado). La subida por cadena no es parte del recorrido (t = 0 en A), pero da la potencia del motor.",
    formulas: ["R_B = h_L − R", "F_{LSM} = mín(m·a_{máx}, P/v)", "F_{ajuste} = c·v"]
  },
  {
    id: "energy",
    title: "Energía",
    text: "La mecánica más la disipada es la inicial más el trabajo de los lanzadores (y de la cadena, mientras quedan carros en la subida). Sin aire, lanzadores, frenos de ajuste ni resorte (como en el anexo), la masa no cambia la rapidez ni las cargas en g: solo escala fuerzas y energías.",
    formulas: ["E_m + E_{disipada} = E_0 + W_{lanzadores}"]
  },
  {
    id: "optimization",
    title: "Optimización",
    text: "Desde el dictamen, mejora un objetivo (menor fuerza g máxima, mayor margen, menor H o menor largo) cambiando solo los valores elegidos, por coordenadas y sección áurea. Cada resultado se verifica con la simulación completa y dice qué lo limita.",
    formulas: ["mín J(x)", "con el dictamen aprobado"]
  },
  {
    id: "validation",
    title: "Validación",
    text: "Pruebas automáticas contra soluciones cerradas: plano inclinado, energía, frenado con y sin aire, velocidad terminal, lanzador, frenos de ajuste, resorte, loop, cresta, la Tabla 5 del anexo y el tren de un carro contra el modelo de partícula. La descarga «Datos de cada instante (CSV)» permite auditar cada estado.",
    formulas: ["d_{det} = v_E²/(2·a_f)", "v_t² = 2·m·g·sin θ/(ρ·C_d·A)"]
  }
]);
