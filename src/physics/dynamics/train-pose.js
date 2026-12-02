/**
 * Pose rígida del tren para dibujarlo: cada carro apoya sus dos ejes de
 * ruedas sobre el riel, su carrocería sigue la cuerda entre ejes y los
 * enganches entre carros son barras de largo fijo entre articulaciones
 * sobre la línea del chasis.
 *
 * La física del tren (train.js) separa los carros una distancia d sobre la
 * vía; acá se resuelve la posición rígida equivalente. Con articulaciones
 * sobre la línea del chasis, la diferencia entre las dos es de segundo
 * orden en la curvatura (centímetros en las curvas de los ejemplos).
 *
 * Si una curva es más cerrada que un carro y no hay pose rígida cerca, se
 * usa la más próxima (el menor error de la barra o de la cuerda), llevada
 * hacia la separación sobre la vía cuanto más se aleja de ella, y el carro se
 * marca `forced`: sin valores inválidos ni saltos.
 */
import { railGeometryAt } from "../track/lift.js";
import { CAR_BOGIE_SPACING_M, CAR_HINGE_OFFSET_M } from "../constants.js";

/** Precisión de las distancias resueltas (m). */
const TOLERANCE_M = 1e-6;
/** Error residual por debajo del cual una solución es exacta (m). */
const EXACT_RESIDUAL_M = 1e-7;
/** Hasta dónde se busca la solución rígida alrededor de la separación sobre la vía (m). */
const SEARCH_HALF_WINDOW_M = 0.5;
/** Hasta esta distancia de la separación sobre la vía, la solución rígida se usa entera (m). */
const FULL_TRUST_M = 0.25;
/**
 * Margen de la búsqueda del eje trasero hacia el delantero (m): la tabla de
 * longitud de arco de las curvas deja la cuerda unas micras más larga que el
 * arco en tramos casi rectos, así que la raíz puede caer apenas después de f − b.
 */
const REAR_SLACK_M = 0.05;
/** Subintervalos de la ventana donde se buscan cambios de signo. */
const SEARCH_SLICES = 10;
const SECANT_ITERATIONS = 12;
const BISECTION_ITERATIONS = 60;
const GOLDEN_ITERATIONS = 40;
const GOLDEN_RATIO = (Math.sqrt(5) - 1) / 2;

/**
 * @typedef {{x: number, y: number}} Point
 * @typedef {{distance: number, x: number, y: number}} Axle
 * @typedef {Object} CarPose
 * @property {Axle} front Eje delantero, sobre el riel.
 * @property {Axle} rear Eje trasero, sobre el riel.
 * @property {Point} center Medio de la cuerda entre ejes.
 * @property {number} angle Ángulo de la cuerda (rad).
 * @property {Point} frontHinge Articulación delantera.
 * @property {Point} rearHinge Articulación trasera.
 * @property {number} distance Promedio de los dos ejes sobre el riel (m).
 * @property {boolean} forced La curva es más cerrada que el carro y la pose es la más próxima.
 * @typedef {{value: number, exact: boolean}} Found
 * @typedef {{value: number, forced: boolean}} Settled
 */

/**
 * Largo de la barra de enganche entre articulaciones (m).
 * @param {{carSpacing: number}} config
 */
export function couplingLength(config) {
  return config.carSpacing - 2 * CAR_HINGE_OFFSET_M;
}

/**
 * Mínimo de |fn| en [low, high] por sección áurea.
 * @param {(x: number) => number} fn @param {number} low @param {number} high
 */
function closest(fn, low, high) {
  let a = low;
  let b = high;
  for (let iteration = 0; iteration < GOLDEN_ITERATIONS; iteration++) {
    const c = b - GOLDEN_RATIO * (b - a);
    const d = a + GOLDEN_RATIO * (b - a);
    if (Math.abs(fn(c)) < Math.abs(fn(d))) b = d;
    else a = c;
  }
  return (a + b) / 2;
}

/**
 * Bisección de un cambio de signo en [low, high].
 * @param {(x: number) => number} fn @param {number} low @param {number} high
 */
function bisect(fn, low, high) {
  let a = low;
  let b = high;
  let fa = fn(a);
  for (let iteration = 0; iteration < BISECTION_ITERATIONS && b - a > TOLERANCE_M; iteration++) {
    const middle = (a + b) / 2;
    const value = fn(middle);
    if (Math.sign(value) === Math.sign(fa)) {
      a = middle;
      fa = value;
    } else {
      b = middle;
    }
  }
  return (a + b) / 2;
}

/**
 * Raíz de `fn` en [low, high], la más cercana a `guess`: primero por secante
 * desde `guess` y, si no converge adentro, buscando cambios de signo en la
 * ventana. Sin raíz, el punto de menor |fn| (`exact: false`), que es donde
 * aparece la raíz cuando la curva se abre.
 * @param {(x: number) => number} fn @param {number} guess @param {number} low @param {number} high
 * @returns {Found}
 */
function solve(fn, guess, low, high) {
  let x0 = guess;
  let f0 = fn(x0);
  if (Math.abs(f0) <= EXACT_RESIDUAL_M) return { value: x0, exact: true };

  let x1 = guess - 0.01;
  let f1 = fn(x1);
  for (let iteration = 0; iteration < SECANT_ITERATIONS && f1 !== f0; iteration++) {
    const x2 = x1 - (f1 * (x1 - x0)) / (f1 - f0);
    if (!Number.isFinite(x2) || x2 < low || x2 > high) break;
    const f2 = fn(x2);
    if (Math.abs(f2) <= EXACT_RESIDUAL_M) return { value: x2, exact: true };
    [x0, f0, x1, f1] = [x1, f1, x2, f2];
  }

  const step = (high - low) / SEARCH_SLICES;
  const samples = Array.from({ length: SEARCH_SLICES + 1 }, (_, index) => {
    const x = low + index * step;
    return { x, value: fn(x) };
  });

  let bracket = -1;
  for (let index = 0; index < SEARCH_SLICES; index++) {
    if (Math.sign(samples[index].value) === Math.sign(samples[index + 1].value)) continue;
    const middle = samples[index].x + step / 2;
    if (bracket < 0 || Math.abs(middle - guess) < Math.abs(samples[bracket].x + step / 2 - guess)) bracket = index;
  }
  if (bracket >= 0) return { value: bisect(fn, samples[bracket].x, samples[bracket + 1].x), exact: true };

  const best = samples.reduce((found, sample) => (Math.abs(sample.value) < Math.abs(found.value) ? sample : found));
  return { value: closest(fn, Math.max(low, best.x - step), Math.min(high, best.x + step)), exact: false };
}

/**
 * Distancia a usar: la encontrada si está cerca de la separación sobre la
 * vía (`guess`); más lejos, una mezcla que llega a `guess` en el borde de la
 * ventana. Así la pose no salta cuando la solución rígida aparece, se aleja
 * o desaparece. `forced` si no es la solución rígida exacta.
 * @param {Found} found @param {number} guess
 * @returns {Settled}
 */
function settle(found, guess) {
  const offset = Math.abs(found.value - guess);
  const weight = Math.min(1, Math.max(0, (SEARCH_HALF_WINDOW_M - offset) / (SEARCH_HALF_WINDOW_M - FULL_TRUST_M)));
  return { value: guess + (found.value - guess) * weight, forced: !found.exact || weight < 1 };
}

/**
 * Carro rígido con el eje delantero en `front`: el trasero queda a la
 * distancia entre ejes, sobre el riel.
 * @param {(distance: number) => Point} rail @param {number} front
 * @returns {CarPose}
 */
function carAt(rail, front) {
  const head = rail(front);
  const chord = (/** @type {number} */ rear) => {
    const tail = rail(rear);
    return Math.hypot(head.x - tail.x, head.y - tail.y) - CAR_BOGIE_SPACING_M;
  };
  const guess = front - CAR_BOGIE_SPACING_M;
  const rear = settle(solve(chord, guess, guess - SEARCH_HALF_WINDOW_M, guess + REAR_SLACK_M), guess);
  const tail = rail(rear.value);

  const length = Math.hypot(head.x - tail.x, head.y - tail.y);
  const angle = Math.atan2(head.y - tail.y, head.x - tail.x);
  const along = length > 0 ? { x: (head.x - tail.x) / length, y: (head.y - tail.y) / length } : { x: 1, y: 0 };
  const center = { x: (head.x + tail.x) / 2, y: (head.y + tail.y) / 2 };

  return {
    front: { distance: front, x: head.x, y: head.y },
    rear: { distance: rear.value, x: tail.x, y: tail.y },
    center,
    angle,
    frontHinge: { x: center.x + along.x * CAR_HINGE_OFFSET_M, y: center.y + along.y * CAR_HINGE_OFFSET_M },
    rearHinge: { x: center.x - along.x * CAR_HINGE_OFFSET_M, y: center.y - along.y * CAR_HINGE_OFFSET_M },
    distance: (front + rear.value) / 2,
    forced: rear.forced
  };
}

/**
 * Pose rígida de cada carro con el delantero en `leadDistance`.
 * @param {any} track
 * @param {import("../track/lift.js").Lift} lift La subida del trazado.
 * @param {number} leadDistance Coordenada s del carro delantero (m).
 * @param {{trainCars: number, carSpacing: number}} config
 * @returns {CarPose[]}
 */
export function trainPose(track, lift, leadDistance, config) {
  const rail = (/** @type {number} */ distance) => railGeometryAt(track, distance, lift);
  const bar = couplingLength(config);
  const cars = [carAt(rail, leadDistance + CAR_BOGIE_SPACING_M / 2)];

  for (let index = 1; index < config.trainCars; index++) {
    const ahead = cars[index - 1];
    const coupling = (/** @type {number} */ front) => {
      const hinge = carAt(rail, front).frontHinge;
      return Math.hypot(hinge.x - ahead.rearHinge.x, hinge.y - ahead.rearHinge.y) - bar;
    };
    const guess = ahead.front.distance - config.carSpacing;
    const front = settle(solve(coupling, guess, guess - SEARCH_HALF_WINDOW_M, guess + SEARCH_HALF_WINDOW_M), guess);
    const car = carAt(rail, front.value);
    cars.push(front.forced ? { ...car, forced: true } : car);
  }

  return cars;
}
