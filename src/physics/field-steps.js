/**
 * El paso de cada valor editable: la grilla en la que se mueven los campos y
 * las manijas de la interfaz. Las correcciones y el optimizador proponen
 * valores en esta misma grilla, así todo se lee con los decimales del paso.
 * La interfaz tiene los mismos pasos (una prueba lo comprueba).
 */

/** Paso de los valores globales del diseño (incluye los del trazado heredado). */
export const FIELD_STEPS = Object.freeze({
  initialHeight: 0.5,
  initialSpeed: 0.1,
  friction: 0.001,
  airDragArea: 0.1,
  brakingLength: 1,
  brakeDeceleration: 0.1,
  springConstant: 100,
  springDamping: 50,
  maxCompression: 0.1,
  loopHeight: 0.5,
  loopTopRadius: 0.25,
  hillHeight: 0.5,
  hillCrestRadius: 1
});

/** Paso de los valores de cada elemento del trazado (la potencia, en W). */
export const ELEMENT_STEPS = Object.freeze({
  point: Object.freeze({ x: 0.5, y: 0.5, loopHeight: 0.5, loopTopRadius: 0.25 }),
  hill: Object.freeze({ x: 0.5, height: 0.5, crestRadius: 1 }),
  booster: Object.freeze({ x: 0.5, y: 0.5, length: 0.5, power: 5000, maxAcceleration: 0.1 }),
  trim: Object.freeze({ x: 0.5, y: 0.5, length: 0.5, damping: 5 }),
  end: Object.freeze({ x: 0.5 })
});

/** Tolerancia relativa al paso para aceptar un múltiplo con error de coma flotante. */
const STEP_TOLERANCE = 1e-6;

/**
 * Si el valor es un múltiplo del paso.
 * @param {number} value
 * @param {number} step
 */
export function onFieldStep(value, step) {
  const steps = value / step;
  return Math.abs(steps - Math.round(steps)) < STEP_TOLERANCE;
}

/**
 * El valor en la grilla del paso. Sin `from`, el múltiplo más cercano; con
 * `from` (el valor de antes), el que se aleja de él: una corrección que sube
 * un valor lo sube hasta el paso siguiente y una que lo baja, hasta el
 * anterior (más corrección, nunca menos).
 * @param {number} value
 * @param {number} step
 * @param {number} [from]
 * @returns {number}
 */
export function toFieldStep(value, step, from) {
  const steps = value / step;
  const nearest = Math.round(steps);
  const onGrid = Math.abs(steps - nearest) < STEP_TOLERANCE;
  const whole = onGrid || from === undefined || value === from ? nearest : value > from ? Math.ceil(steps) : Math.floor(steps);
  return Number((whole * step).toPrecision(12));
}

/**
 * Copia del parche con sus valores globales en el paso, alejándose de los del
 * diseño original. Lo demás (el trazado, los textos) queda igual.
 * @param {Record<string, any>} original
 * @param {Record<string, unknown>} patch
 * @returns {Record<string, unknown>}
 */
export function snapPatch(original, patch) {
  return Object.fromEntries(
    Object.entries(patch).map(([key, value]) => {
      const step = FIELD_STEPS[/** @type {keyof typeof FIELD_STEPS} */ (key)];
      return [key, typeof value === "number" && step ? toFieldStep(value, step, original[key]) : value];
    })
  );
}

/**
 * Copia del trazado con cada valor que cambió respecto del original en su
 * paso (alejándose del valor original del mismo elemento).
 * @param {ReadonlyArray<import("./track/elements.js").TrackElement>} originalTrack
 * @param {ReadonlyArray<import("./track/elements.js").TrackElement>} track
 * @returns {import("./track/elements.js").TrackElement[]}
 */
export function snapTrack(originalTrack, track) {
  return track.map((element, index) => {
    const steps = /** @type {Record<string, number> | undefined} */ (ELEMENT_STEPS[/** @type {keyof typeof ELEMENT_STEPS} */ (element.type)]);
    if (!steps) return element;

    const before = /** @type {Record<string, any> | undefined} */ (originalTrack[index]?.type === element.type ? originalTrack[index] : undefined);
    const source = /** @type {Record<string, any>} */ (element);
    /** @type {(value: number, step: number, old: number | undefined) => number} */
    const snap = (value, step, old) => (value === old ? value : toFieldStep(value, step, old));
    /** @type {Record<string, any>} */
    const next = { ...source };

    for (const [field, step] of Object.entries(steps)) {
      if (field !== "loopHeight" && field !== "loopTopRadius" && typeof source[field] === "number") next[field] = snap(source[field], step, before?.[field]);
    }
    if (source.loop) {
      next.loop = {
        ...source.loop,
        height: snap(source.loop.height, steps.loopHeight, before?.loop?.height),
        topRadius: snap(source.loop.topRadius, steps.loopTopRadius, before?.loop?.topRadius)
      };
    }
    return /** @type {import("./track/elements.js").TrackElement} */ (/** @type {unknown} */ (next));
  });
}
