import { railGeometryAt } from "../../physics/track/lift.js";
import { trainPose } from "../../physics/dynamics/train-pose.js";
import { DEFAULT_CONFIG } from "../../physics/config.js";
import { PALETTE } from "./palette.js";
import { box, circle, ellipse } from "./draw.js";
import { CART_LENGTH_M } from "./camera.js";
import { drawPassenger } from "./passengers.js";

/** Asientos por carrito (coincide con SEATS_PER_CART del juego): dos filas de dos. */
export const SEATS_PER_CART = 4;

/** Filas de asientos por carrito: atrás y adelante. */
const SEAT_ROWS = 2;

/**
 * Pasajeros del lado de atrás de cada fila (unidades de diseño): un poco más
 * atrás, más arriba y más chicos que los del lado visible, que los tapan en parte.
 */
const FAR_SEAT = Object.freeze({ dx: -6, dy: -3, scale: 0.9 });

/** Píxeles de diseño por metro: el carrito mide 2,8 m = 84 unidades. */
export const DESIGN_PX_PER_METRE = 30;

/**
 * Geometría del carrito en unidades de diseño (y hacia abajo, origen en la
 * línea del chasis, que pasa por los puntos de apoyo de las ruedas). La
 * carrocería es un trapecio: base de `halfLength` y techo de `roofHalfLength`,
 * como en la librería (CAR_LENGTH_M, CAR_ROOF_LENGTH_M).
 */
export const CART = Object.freeze({
  halfLength: 42,
  roofHalfLength: 30,
  bodyTop: -33,
  bodyBottom: -11,
  panelTop: -29,
  panelBottom: -15,
  wheelRadius: 5,
  wheelY: -5,
  bogieOffset: 26,
  seatOffset: 16,
  lapBarY: -37
});

/**
 * Media anchura de la carrocería a la altura `y` (unidades de diseño): el
 * lado inclinado va de la base al techo.
 * @param {number} y
 */
function bodyHalfWidth(y) {
  const fromTop = (y - CART.bodyTop) / (CART.bodyBottom - CART.bodyTop);
  return CART.roofHalfLength + (CART.halfLength - CART.roofHalfLength) * fromTop;
}

/** Radio real de las ruedas (m): 5 unidades de diseño a 30 por metro. */
const WHEEL_RADIUS_M = 5 / 30;

/** Altura (m) por debajo de la cual se proyecta sombra en el suelo. */
const SHADOW_HEIGHT_M = 4;

/** Por debajo de este largo en pantalla (px), el tren lleva un marcador para encontrarlo. */
const MIN_VISIBLE_TRAIN_PX = 12;
/** Radio del halo del marcador y largo de su flecha (px, espacio de pantalla). */
const MARKER_HALO_PX = 11;
const MARKER_ARROW_PX = 9;

/**
 * Cantidad de carritos necesarios para los pasajeros.
 * @param {ReadonlyArray<any>} passengers
 */
export function cartCountFor(passengers) {
  return Math.max(1, Math.ceil(passengers.length / SEATS_PER_CART));
}

/**
 * Carrocería y ruedas de un carrito en coordenadas locales.
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} index Índice del carrito (0 = delantero).
 * @param {boolean} isLead
 * @param {boolean} isLast
 */
function drawCartBody(ctx, index, isLead, isLast, wheelAngle = 0) {
  for (const bogieX of [-CART.bogieOffset, CART.bogieOffset]) {
    box(ctx, bogieX - 9, CART.wheelY - 5, 18, 7, PALETTE.bogie, 2);

    for (const wheelX of [bogieX - 5.5, bogieX + 5.5]) {
      circle(ctx, wheelX, CART.wheelY, CART.wheelRadius, PALETTE.wheel);
      circle(ctx, wheelX, CART.wheelY, CART.wheelRadius * 0.45, PALETTE.wheelRim);
      // Un rayo que gira con la rueda: ángulo = s/r (rueda sin deslizar).
      const spokeX = Math.cos(wheelAngle) * CART.wheelRadius * 0.85;
      const spokeY = Math.sin(wheelAngle) * CART.wheelRadius * 0.85;
      ctx.strokeStyle = PALETTE.wheelRim;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(wheelX - spokeX, CART.wheelY - spokeY);
      ctx.lineTo(wheelX + spokeX, CART.wheelY + spokeY);
      ctx.stroke();
    }
  }

  const body = ctx.createLinearGradient(0, CART.bodyTop, 0, CART.bodyBottom);
  body.addColorStop(0, PALETTE.cartLight);
  body.addColorStop(0.35, PALETTE.cart);
  body.addColorStop(1, PALETTE.cartDark);

  // Trapecio con las esquinas del techo redondeadas: la trompa y la cola se inclinan hacia adentro.
  const roof = CART.roofHalfLength;
  const slope = (CART.halfLength - roof) / (CART.bodyBottom - CART.bodyTop);
  const corner = 4;
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(-roof + corner, CART.bodyTop);
  ctx.lineTo(roof - corner, CART.bodyTop);
  ctx.quadraticCurveTo(roof, CART.bodyTop, roof + slope * corner, CART.bodyTop + corner);
  ctx.lineTo(CART.halfLength, CART.bodyBottom);
  ctx.lineTo(-CART.halfLength, CART.bodyBottom);
  ctx.lineTo(-roof - slope * corner, CART.bodyTop + corner);
  ctx.quadraticCurveTo(-roof, CART.bodyTop, -roof + corner, CART.bodyTop);
  ctx.closePath();
  ctx.fill();

  const panel = bodyHalfWidth(CART.panelTop) - 5;
  box(ctx, -panel, CART.panelTop, panel * 2, CART.panelBottom - CART.panelTop, PALETTE.cartPanel, 3);
  box(ctx, -roof + 2, CART.bodyTop - 1.5, (roof - 2) * 2, 3, PALETTE.cartTrim, 1.5);

  const badgeX = -panel + 9;
  circle(ctx, badgeX, (CART.panelTop + CART.panelBottom) / 2, 5.5, PALETTE.cartTrim);
  ctx.fillStyle = "#ffffff";
  ctx.font = "800 7px Nunito, system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(String(index + 1), badgeX, (CART.panelTop + CART.panelBottom) / 2 + 0.5);

  const lightY = CART.bodyTop + 14;
  if (isLead) {
    const lightX = bodyHalfWidth(lightY) - 3;
    circle(ctx, lightX, lightY, 5, PALETTE.headlightGlow);
    circle(ctx, lightX, lightY, 2.6, PALETTE.headlight);
    circle(ctx, lightX, lightY, 1, "#ffffff");
  }

  if (isLast) {
    box(ctx, -bodyHalfWidth(CART.bodyBottom - 6) + 0.5, CART.bodyBottom - 8, 2.5, 5, PALETTE.danger, 1);
  }
}

/**
 * Barra de seguridad sobre los pasajeros.
 * @param {CanvasRenderingContext2D} ctx
 */
function drawLapBar(ctx) {
  ctx.strokeStyle = PALETTE.lapBar;
  ctx.lineWidth = 3.2;
  ctx.lineCap = "round";
  const ends = [-CART.roofHalfLength + 3, CART.roofHalfLength - 5];
  ctx.beginPath();
  ctx.moveTo(ends[0], CART.lapBarY);
  ctx.lineTo(ends[1], CART.lapBarY);
  ctx.stroke();

  for (const x of [ends[0], 0, ends[1]]) {
    box(ctx, x - 1.6, CART.lapBarY, 3.2, CART.bodyTop - CART.lapBarY + 2, PALETTE.lapBar, 1);
  }
}

/**
 * Asientos (respaldos) detrás de los pasajeros.
 * @param {CanvasRenderingContext2D} ctx
 */
function drawSeats(ctx) {
  for (const seatX of [-CART.seatOffset, CART.seatOffset]) {
    box(ctx, seatX - 14, -46, 9, 30, PALETTE.seatDark, 3);
    box(ctx, seatX - 12, -44, 7, 26, PALETTE.seat, 2);
  }
}

/**
 * Lugar del asiento `seat` de un carrito: los dos primeros del lado visible
 * (fila de atrás y de adelante) y los otros dos detrás de ellos.
 * @param {number} seat
 * @returns {{x: number, far: boolean}}
 */
export function seatPlacement(seat) {
  const row = seat % SEAT_ROWS;
  return { x: row === 0 ? -CART.seatOffset : CART.seatOffset, far: seat >= SEAT_ROWS };
}

/**
 * Pasajero del lado de atrás de una fila: desplazado y achicado alrededor de su asiento.
 * @param {CanvasRenderingContext2D} ctx
 * @param {any} passenger
 * @param {number} seatX
 * @param {import("./passengers.js").Motion} motion
 */
function drawFarPassenger(ctx, passenger, seatX, motion) {
  ctx.save();
  ctx.translate(seatX + FAR_SEAT.dx, FAR_SEAT.dy);
  ctx.scale(FAR_SEAT.scale, FAR_SEAT.scale);
  ctx.translate(-seatX, 0);
  drawPassenger(ctx, passenger, seatX, motion);
  ctx.restore();
}

/**
 * Un carrito completo con sus pasajeros, en coordenadas locales.
 * @param {CanvasRenderingContext2D} ctx
 * @param {ReadonlyArray<any>} passengers
 * @param {import("./passengers.js").Motion} motion
 * @param {number} index
 * @param {number} count
 */
function drawCart(ctx, passengers, motion, index, count) {
  drawSeats(ctx);

  const seated = passengers.map((passenger, seat) => ({ passenger, ...seatPlacement(seat) }));
  // Primero los de atrás de cada fila, para que los del lado visible los tapen.
  for (const rider of seated) if (rider.far) drawFarPassenger(ctx, rider.passenger, rider.x, motion);
  for (const rider of seated) if (!rider.far) drawPassenger(ctx, rider.passenger, rider.x, motion);

  drawCartBody(ctx, index, index === 0, index === count - 1, motion.wheelAngle);
  drawLapBar(ctx);
}

/**
 * Pose de cada carrito del tren en pantalla: la pose rígida de la librería
 * (ejes sobre el riel, carrocería sobre la cuerda entre ejes y enganches de
 * largo fijo entre articulaciones), con la separación de la configuración.
 * @param {import("./camera.js").Camera} camera
 * @param {any} track
 * @param {any} state
 * @param {number} count
 * @param {number} carSpacing Separación entre centros (m).
 */
export function cartPoses(camera, track, state, count, carSpacing) {
  const screen = (/** @type {{x: number, y: number}} */ point) => ({ x: camera.toX(point.x), y: camera.toY(point.y) });

  return trainPose(track, camera.lift.geometry, state.distance, { trainCars: count, carSpacing }).map(car => ({
    ...screen(car.center),
    height: car.center.y,
    rotation: -car.angle,
    kind: railGeometryAt(track, car.distance, camera.lift.geometry).kind,
    wheelDistance: car.front.distance,
    front: { ...screen(car.front), distance: car.front.distance },
    rear: { ...screen(car.rear), distance: car.rear.distance },
    frontHinge: screen(car.frontHinge),
    rearHinge: screen(car.rearHinge)
  }));
}

/**
 * Halo y flecha en espacio de pantalla cuando el tren mide pocos píxeles:
 * se lo encuentra sin agrandar su geometría.
 * @param {CanvasRenderingContext2D} ctx
 * @param {{x: number, y: number}} lead
 */
function drawTrainMarker(ctx, lead) {
  ctx.save();
  ctx.strokeStyle = PALETTE.marker;
  ctx.lineWidth = 2;
  ctx.globalAlpha = 0.85;
  ctx.beginPath();
  ctx.arc(lead.x, lead.y, MARKER_HALO_PX, 0, Math.PI * 2);
  ctx.stroke();

  const tipY = lead.y - MARKER_HALO_PX - 2;
  ctx.fillStyle = PALETTE.marker;
  ctx.beginPath();
  ctx.moveTo(lead.x, tipY);
  ctx.lineTo(lead.x - MARKER_ARROW_PX / 2, tipY - MARKER_ARROW_PX);
  ctx.lineTo(lead.x + MARKER_ARROW_PX / 2, tipY - MARKER_ARROW_PX);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/** @typedef {ReturnType<typeof cartPoses>[number]} CartPose */

/**
 * Tren completo: sombras, enganches y carritos de atrás hacia adelante.
 * Devuelve las poses que dibujó (la primera es el carro delantero).
 * @param {import("./index.js").Frame} frame
 * @returns {CartPose[]}
 */
export function drawTrain({ ctx, camera, scene }) {
  const passengers = scene.passengers ?? [];
  // Los carros del tren simulado (pueden ir vacíos); sin tren articulado, los que piden los pasajeros.
  const count = Math.max(scene.state.cars?.length ?? 0, cartCountFor(passengers));
  const carts = cartPoses(camera, scene.track, scene.state, count, scene.config?.carSpacing ?? DEFAULT_CONFIG.carSpacing);
  const unit = camera.scale / DESIGN_PX_PER_METRE;

  for (const cart of carts) {
    if (cart.height > SHADOW_HEIGHT_M) continue;
    const alpha = 1 - cart.height / SHADOW_HEIGHT_M;
    ctx.globalAlpha = alpha;
    ellipse(ctx, cart.x, camera.groundY, CART.halfLength * unit * 0.9, 4 * unit, PALETTE.shadow);
    ctx.globalAlpha = 1;
  }

  ctx.strokeStyle = PALETTE.coupling;
  ctx.lineWidth = 4 * unit;
  ctx.lineCap = "round";

  // Barra de largo fijo entre la articulación trasera de un carro y la delantera del siguiente.
  for (let index = 1; index < carts.length; index++) {
    const { rearHinge } = carts[index - 1];
    const { frontHinge } = carts[index];

    ctx.beginPath();
    ctx.moveTo(rearHinge.x, rearHinge.y);
    ctx.lineTo(frontHinge.x, frontHinge.y);
    ctx.stroke();
  }

  for (let index = carts.length - 1; index >= 0; index--) {
    const cart = carts[index];

    ctx.save();
    ctx.translate(cart.x, cart.y);
    ctx.rotate(cart.rotation);
    ctx.scale(unit, unit);

    drawCart(
      ctx,
      passengers.slice(index * SEATS_PER_CART, (index + 1) * SEATS_PER_CART),
      {
        cartRotation: cart.rotation,
        tangentialAcceleration: scene.state.tangentialAcceleration,
        // Con el tren articulado, cada carro siente su propia fuerza g.
        load: scene.state.cars?.[index]?.load ?? scene.state.load,
        wheelAngle: cart.wheelDistance / WHEEL_RADIUS_M,
        speed: scene.state.speed,
        time: scene.state.time,
        inLoop: cart.kind === "loop"
      },
      index,
      count
    );

    ctx.restore();
  }

  if (CART_LENGTH_M * count * camera.scale < MIN_VISIBLE_TRAIN_PX && carts[0]) drawTrainMarker(ctx, carts[0]);

  return carts;
}
