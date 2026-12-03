/**
 * Constantes físicas y numéricas de la librería.
 *
 * Todas las magnitudes se expresan en unidades del Sistema Internacional.
 * Los límites del dictamen siguen el anexo del proyecto
 * «Certificador de montaña rusa».
 */

/** Aceleración de la gravedad de referencia (m/s²). */
export const GRAVITY = 9.81;

/** Desaceleración máxima tolerable de los frenos: 1 g (m/s²). */
export const MAX_BRAKE_DECELERATION = 9.81;

/** Límite superior de carga admisible para los pasajeros (g). */
export const DEFAULT_MAX_LOAD = 5;

/** Límite inferior de carga admisible (sensación de ingravidez) (g). */
export const DEFAULT_MIN_LOAD = -1;

/** Umbral de rapidez por debajo del cual el tren se considera detenido (m/s). */
export const DEFAULT_MIN_SPEED = 0.5;

/** Paso máximo del integrador RK4 (s). Coincide con el Δt propuesto en el anexo. */
export const DEFAULT_MAX_SUBSTEP = 0.001;

/** Rapidez por debajo de la cual se evalúa el equilibrio estático (m/s). */
export const REST_SPEED_EPSILON = 1e-10;

/** Aceleración por debajo de la cual el tren se considera en reposo (m/s²). */
export const REST_ACCELERATION_EPSILON = 1e-9;

/**
 * Frenado con resorte y amortiguador: el tren se da por detenido dentro de la
 * zona de frenado con rapidez menor que SPRING_REST_SPEED (m/s) y con lo que
 * la fuerza neta todavía podría llevarlo, |a|·m/k, menor que
 * SPRING_REST_EXCURSION (m). Con un amortiguador fuerte la cola es
 * sobreamortiguada (τ ≈ c/k): el resorte y el amortiguador casi se equilibran,
 * el tren se acerca a su equilibrio cada vez más lento y, con la fricción de
 * Coulomb del modelo (μ_s = μ_k), no llega a detenerse nunca. A 1 cm/s avanza
 * menos de 0,2 mm por cuadro (1/60 s). En el extremo de una oscilación, en
 * cambio, |a|·m/k es la compresión que le falta devolver: por eso la escala
 * es la del resorte y no una aceleración fija (con un resorte blando y un
 * tren pesado, |a| es chica aunque falten metros).
 */
export const SPRING_REST_SPEED = 0.01;
export const SPRING_REST_EXCURSION = 0.005;

/** Iteraciones de bisección para localizar un punto de retorno (v = 0). */
export const TURNING_POINT_ITERATIONS = 35;

/** Longitud del tramo horizontal de aproximación a la estación (m). */
export const APPROACH_LENGTH = 8;

/** Muestras de la tabla de longitud de arco por tramo curvo. */
export const ARC_LENGTH_SAMPLES = 400;

/** Resolución de la polilínea exportada para dibujar cada tramo. */
export const DRAW_DIVISIONS = Object.freeze({ curve: 100, loop: 240, line: 20, flat: 20 });

/**
 * Tramo de embarque a nivel del suelo antes del pie de la subida (m): entra
 * el tren entero de 4 carros (13 m), así ningún carro detrás de A queda en el aire.
 */
export const LIFT_LEAD_IN_M = 15;

/** Radio nominal del empalme cóncavo entre el embarque y la rampa de la cadena (m). */
export const LIFT_FOOT_RADIUS_M = 8;

/**
 * Con caídas suaves, la cima de la subida es la más amplia que no sobresale
 * de A más que esto (m). Con caídas empinadas manda LIFT_MIN_CREST_RADIUS_M.
 */
export const LIFT_MAX_CREST_RISE_M = 0.3;

/**
 * Radio mínimo del empalme convexo de la cima (m), como en una subida real:
 * con caídas empinadas la cima sobresale de A (0,51 m en el anexo, 2,3 m con
 * 45°), pero los carros que todavía están detrás de A la cruzan sin perder
 * contacto.
 */
export const LIFT_MIN_CREST_RADIUS_M = 8;

/** Radio máximo del empalme convexo de la cima, para caídas casi horizontales (m). */
export const LIFT_MAX_CREST_RADIUS_M = 50;

/** Largo de la carrocería de un carro (m). */
export const CAR_LENGTH_M = 2.8;

/** Distancia entre los dos ejes de ruedas de un carro (m). */
export const CAR_BOGIE_SPACING_M = 52 / 30;

/** Distancia del centro del carro a cada articulación, sobre la línea del chasis (m). */
export const CAR_HINGE_OFFSET_M = 40 / 30;

/**
 * Carrocería de perfil trapezoidal, como la de los carros reales: la base
 * mide CAR_LENGTH_M y el techo CAR_ROOF_LENGTH_M, así los carros caben en
 * las curvas cóncavas sin que se toquen sus techos (m, sobre la línea del chasis).
 */
export const CAR_ROOF_LENGTH_M = 2;
export const CAR_BODY_BOTTOM_M = 11 / 30;
export const CAR_BODY_TOP_M = 33 / 30;

/** Enganche más corto admitido entre carrocerías: el del tren dibujado (m). */
export const MIN_COUPLING_GAP_M = 0.45;

/** Separación mínima entre centros de carros: el largo del carro más el enganche más corto (m). */
export const MIN_CAR_SPACING_M = Math.round((CAR_LENGTH_M + MIN_COUPLING_GAP_M) * 1000) / 1000;

/**
 * Radio más chico de una curva cóncava (loops, valles) por el que pasa el
 * tren a la separación mínima sin que se toquen los techos de dos carros
 * (2,86 m) ni la carrocería toque el riel (2,02 m).
 */
export const MIN_CONCAVE_CAR_RADIUS_M = 3;

/**
 * Radio más chico de una curva convexa (crestas) sin que el riel, que se
 * levanta entre los dos ejes, toque el chasis (1,21 m).
 */
export const MIN_CONVEX_CAR_RADIUS_M = 1.25;

/**
 * Diferencia máxima entre la distancia de la pose rígida dibujada y la del
 * modelo (s − i·d), redondeada hacia arriba: en el anexo con 6 carros, el
 * último en la cima del loop se aparta 10,65 cm (la suma de cinco enganches
 * de unos 2 cm).
 */
export const MAX_POSE_DRIFT_M = 0.107;
