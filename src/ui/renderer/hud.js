import { PALETTE } from "./palette.js";
import { panel, arrow, clamp, fmt, FONT_FAMILY } from "./draw.js";
import { CART, DESIGN_PX_PER_METRE } from "./train.js";
import { forceArrows } from "./forces.js";
import { formatNumber, symbolParts } from "../format.ts";
import { lowerLoadLimit } from "../charts/definitions.js";
import { formatValue } from "../../lib/value-format.ts";

const GAUGE = Object.freeze({
  radius: 44,
  // Debajo del botón «Vista» del lienzo (arriba a la derecha), a 10 px del borde.
  edge: 10,
  centerY: 130,
  ring: 11,
  needle: 0.82,
  panelWidth: 128,
  panelHeight: 100,
  panelTop: 64,
  nearBand: 0.12,
  padding: 1
});

const HUD_PANEL = Object.freeze({ left: 14, top: 14, width: 212, height: 86, line: 18 });

/** Píxeles de flecha por cada peso (m·g) de fuerza. */
const ARROW_PX_PER_WEIGHT = 42;
/** Separación entre las flechas tangenciales paralelas (px): una línea de etiqueta. */
const TANGENT_ROW_PX = 12;
/** Distancia de la punta de la flecha a su etiqueta (px). */
const FORCE_LABEL_GAP_PX = 10;
/** Cuánto baja el subíndice respecto de la letra (px). */
const SUBSCRIPT_DROP_PX = 4;
const MPS_TO_KMH = 3.6;

/**
 * Color semántico de una fuerza g respecto a los límites.
 * @param {number} load
 * @param {number} minLoad
 * @param {number} maxLoad
 */
function loadColor(load, minLoad, maxLoad) {
  const band = GAUGE.nearBand * (maxLoad - minLoad);

  if (load < minLoad || load > maxLoad) return PALETTE.danger;
  if (load < minLoad + band || load > maxLoad - band) return PALETTE.warning;
  return PALETTE.safe;
}

/**
 * Límites que aplica el motor: con «siempre apoyado» el de abajo es 0 g
 * (n_mín queda oculto en ese modo), como en la gráfica de fuerza g.
 * @param {{ contactModel?: string, minLoad: number, maxLoad: number }} config
 * @returns {{ lower: number, upper: number }}
 */
export function gaugeRange(config) {
  return { lower: lowerLoadLimit(config), upper: config.maxLoad };
}

/**
 * Límites del medidor de fuerza g, como en su campo: «−1,0 g» y «5,0 g»;
 * con «siempre apoyado», «0 g» abajo.
 * @param {{ contactModel?: string, minLoad: number, maxLoad: number }} config
 * @returns {[string, string]}
 */
export function gaugeLimitTexts(config) {
  const { lower } = gaugeRange(config);
  const lowerText = config.contactModel === "strict" ? `${formatNumber(lower, 0)} g` : formatValue("minLoad", lower);
  return [lowerText, formatValue("maxLoad", config.maxLoad)];
}

/**
 * Indicador semicircular de fuerza g, n = N/(mg).
 * @param {import("./index.js").Frame} frame
 */
export function drawGauge({ ctx, camera, scene, options }) {
  const { config, state } = scene;
  const box = gaugePanel(camera.width, options.gaugeRightClear);
  const centerX = box.left + box.width / 2;
  const centerY = GAUGE.centerY;
  const { lower, upper } = gaugeRange(config);
  const low = lower - GAUGE.padding;
  const high = upper + GAUGE.padding;
  const angleFor = (/** @type {number} */ value) => Math.PI + ((clamp(value, low, high) - low) / (high - low)) * Math.PI;
  const band = GAUGE.nearBand * (upper - lower);

  panel(ctx, box.left, box.top, box.width, box.height, PALETTE.panel, PALETTE.panelBorder);

  const zones = [
    [low, lower, PALETTE.danger],
    [lower, lower + band, PALETTE.warning],
    [lower + band, upper - band, PALETTE.safe],
    [upper - band, upper, PALETTE.warning],
    [upper, high, PALETTE.danger]
  ];

  ctx.lineWidth = GAUGE.ring;
  ctx.lineCap = "butt";

  for (const [from, to, color] of zones) {
    ctx.strokeStyle = /** @type {string} */ (color);
    ctx.beginPath();
    ctx.arc(centerX, centerY, GAUGE.radius, angleFor(Number(from)), angleFor(Number(to)));
    ctx.stroke();
  }

  const needleAngle = angleFor(state.load);

  ctx.strokeStyle = PALETTE.text;
  ctx.lineWidth = 2.5;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(centerX, centerY);
  ctx.lineTo(centerX + Math.cos(needleAngle) * GAUGE.radius * GAUGE.needle, centerY + Math.sin(needleAngle) * GAUGE.radius * GAUGE.needle);
  ctx.stroke();

  ctx.fillStyle = PALETTE.text;
  ctx.beginPath();
  ctx.arc(centerX, centerY, 3.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.font = `600 9px ${FONT_FAMILY}`;
  ctx.fillStyle = PALETTE.muted;
  ctx.textBaseline = "top";
  ctx.textAlign = "left";
  const [minText, maxText] = gaugeLimitTexts(config);
  ctx.fillText(minText, centerX - GAUGE.radius - 8, centerY + 4);
  ctx.textAlign = "right";
  ctx.fillText(maxText, centerX + GAUGE.radius + 8, centerY + 4);

  ctx.textAlign = "center";
  ctx.font = `800 15px ${FONT_FAMILY}`;
  ctx.fillStyle = loadColor(state.load, lower, upper);
  ctx.fillText(`${fmt(state.load, 2)} g`, centerX, centerY + 6);

  ctx.font = `600 9px ${FONT_FAMILY}`;
  ctx.fillStyle = PALETTE.muted;
  ctx.fillText("fuerza g", centerX, centerY + 24);
}

/**
 * El panel del medidor de fuerza g (px del lienzo): arriba a la derecha,
 * debajo de «Vista». `rightClear` es lo que deja libre a su derecha: 10 px, o
 * la columna de controles del teléfono (`COLUMN_CLEAR_PX`), que lo taparía.
 * @param {number} width ancho del lienzo
 * @param {number} [rightClear]
 */
export function gaugePanel(width, rightClear = GAUGE.edge) {
  return { left: width - rightClear - GAUGE.panelWidth, top: GAUGE.panelTop, width: GAUGE.panelWidth, height: GAUGE.panelHeight };
}

/**
 * Lecturas numéricas principales (arriba a la izquierda).
 * @param {import("./index.js").Frame} frame
 */
export function drawReadings({ ctx, scene }) {
  const { state, config } = scene;

  panel(ctx, HUD_PANEL.left, HUD_PANEL.top, HUD_PANEL.width, HUD_PANEL.height, PALETTE.panel, PALETTE.panelBorder);

  const rows = [
    ["Rapidez", `${fmt(state.speed, 1)} m/s · ${fmt(state.speed * MPS_TO_KMH, 0)} km/h`, PALETTE.text],
    ["Fuerza g", `${fmt(state.load, 2)} g`, loadColor(state.load, config.minLoad, config.maxLoad)],
    ["Tramo", state.section, PALETTE.text],
    ["Tiempo", `${fmt(state.time, 2)} s`, PALETTE.text]
  ];

  ctx.textBaseline = "middle";

  rows.forEach(([name, value, color], index) => {
    const y = HUD_PANEL.top + 14 + index * HUD_PANEL.line;

    ctx.textAlign = "left";
    ctx.font = `600 10px ${FONT_FAMILY}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText(String(name), HUD_PANEL.left + 12, y);

    ctx.textAlign = "right";
    ctx.font = `700 11px ${FONT_FAMILY}`;
    ctx.fillStyle = String(color);
    ctx.fillText(String(value), HUD_PANEL.left + HUD_PANEL.width - 12, y);
  });
}

/**
 * Flechas de las fuerzas sobre el carro delantero (`forces.js`). Nacen en
 * el centro de su carrocería: P hacia abajo, N perpendicular a la cuerda
 * del carro (hacia arriba del riel) y las tangenciales a lo largo de ella,
 * positivas en el sentido de la vía. Las tangenciales van en filas
 * paralelas para que sus etiquetas no se encimen.
 * @param {import("./index.js").Frame} frame
 * @param {import("./train.js").CartPose | undefined} lead
 */
export function drawForces({ ctx, camera, scene }, lead) {
  if (!lead) return;

  const cos = Math.cos(lead.rotation);
  const sin = Math.sin(lead.rotation);
  const bodyCentre = ((CART.bodyTop + CART.bodyBottom) / 2 / DESIGN_PX_PER_METRE) * camera.scale;
  const originX = lead.x - sin * bodyCentre;
  const originY = lead.y + cos * bodyCentre;
  /** Direcciones en pantalla (y hacia abajo). */
  const directions = { down: [0, 1], normal: [sin, -cos], tangent: [cos, sin] };
  const arrows = forceArrows(scene.state, scene.config);
  const tangential = arrows.filter(force => force.axis === "tangent");

  for (const force of arrows) {
    const [dx, dy] = directions[force.axis];
    const row = force.axis === "tangent" ? (tangential.indexOf(force) - (tangential.length - 1) / 2) * TANGENT_ROW_PX : 0;
    const fromX = originX + directions.normal[0] * row;
    const fromY = originY + directions.normal[1] * row;
    const length = force.weights * ARROW_PX_PER_WEIGHT;
    const toX = fromX + dx * length;
    const toY = fromY + dy * length;
    const outward = Math.sign(force.weights) || 1;

    arrow(ctx, fromX, fromY, toX, toY, force.color, 2.5);
    drawForceSymbol(ctx, force.symbol, force.color, toX + dx * outward * FORCE_LABEL_GAP_PX, toY + dy * outward * FORCE_LABEL_GAP_PX);
  }
}

/**
 * Etiqueta de una flecha: la letra y, si tiene, el subíndice más chico y
 * más abajo (F_aire → F con «aire»), con un halo claro para leerse sobre la vía.
 * @param {CanvasRenderingContext2D} ctx
 * @param {string} symbol
 * @param {string} color
 * @param {number} x Centro de la etiqueta.
 * @param {number} y
 */
function drawForceSymbol(ctx, symbol, color, x, y) {
  const { base, sub, rest = "" } = symbolParts(symbol);
  const baseFont = `800 11px ${FONT_FAMILY}`;
  const subFont = `700 8px ${FONT_FAMILY}`;

  ctx.save();
  ctx.font = baseFont;
  const baseWidth = ctx.measureText(base).width;
  ctx.font = subFont;
  const subWidth = sub ? ctx.measureText(sub).width : 0;
  ctx.font = baseFont;
  const restWidth = rest ? ctx.measureText(rest).width : 0;
  const left = x - (baseWidth + subWidth + restWidth) / 2;

  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.lineJoin = "round";
  ctx.lineWidth = 3;
  ctx.strokeStyle = PALETTE.labelHalo;
  ctx.fillStyle = color;

  ctx.font = baseFont;
  ctx.strokeText(base, left, y);
  ctx.fillText(base, left, y);

  if (sub) {
    ctx.font = subFont;
    ctx.strokeText(sub, left + baseWidth, y + SUBSCRIPT_DROP_PX);
    ctx.fillText(sub, left + baseWidth, y + SUBSCRIPT_DROP_PX);
  }
  if (rest) {
    ctx.font = baseFont;
    ctx.strokeText(rest, left + baseWidth + subWidth, y);
    ctx.fillText(rest, left + baseWidth + subWidth, y);
  }

  ctx.restore();
}
