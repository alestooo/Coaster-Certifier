<script lang="ts">
  import { FORCE_KINDS } from "../../ui/renderer/forces.js";

  /**
   * Diagrama de cuerpo libre de la Guía: un carro que baja por una pendiente
   * de ángulo θ, con el peso, la normal, la rodadura y el aire. Los colores
   * son los de las flechas de la Vista.
   */

  type Point = { x: number; y: number };

  const SLOPE_DEG = 25;
  const ANGLE = (SLOPE_DEG * Math.PI) / 180;
  /** Pendiente de (TOP) a (BOTTOM), el suelo a la altura de BOTTOM. */
  const TOP: Point = { x: 20, y: 40 };
  const RUN = 220;
  const BOTTOM: Point = { x: TOP.x + RUN, y: TOP.y + RUN * Math.tan(ANGLE) };
  /** A lo largo de la vía, hacia abajo (el sentido del movimiento), y perpendicular hacia afuera. */
  const ALONG: Point = { x: Math.cos(ANGLE), y: Math.sin(ANGLE) };
  const OUT: Point = { x: Math.sin(ANGLE), y: -Math.cos(ANGLE) };
  const CAR = { width: 44, height: 22 };
  const HEAD = { length: 8, half: 4 };
  const THETA_RADIUS = 34;

  const at = (from: Point, direction: Point, distance: number): Point => ({ x: from.x + direction.x * distance, y: from.y + direction.y * distance });
  const backward: Point = { x: -ALONG.x, y: -ALONG.y };

  const contact = at(TOP, ALONG, 118 / Math.cos(ANGLE));
  const center = at(contact, OUT, CAR.height / 2);
  const roof = at(contact, OUT, CAR.height);

  const color = (id: string) => FORCE_KINDS.find(kind => kind.id === id)?.color ?? "currentColor";

  interface Arrow {
    id: string;
    from: Point;
    to: Point;
    label: string;
    sub: string;
    labelAt: Point;
  }

  /** La etiqueta va a `labelGap` px de la punta, en la dirección `labelSide`, con su base a la izquierda. */
  function arrow(id: string, from: Point, direction: Point, length: number, label: string, sub: string, labelSide: Point, labelGap: number): Arrow {
    const to = at(from, direction, length);
    return { id, from, to, label, sub, labelAt: at(to, labelSide, labelGap) };
  }

  const INWARD: Point = { x: -OUT.x, y: -OUT.y };

  const ARROWS: readonly Arrow[] = [
    arrow("weight", center, { x: 0, y: 1 }, 58, "P", "", { x: 1, y: 0.3 }, 7),
    arrow("normal", center, OUT, 56, "N", "", { x: 1, y: 0.2 }, 6),
    arrow("friction", at(contact, OUT, 3), backward, 40, "f", "", INWARD, 15),
    arrow("air", roof, backward, 44, "F", "aire", OUT, 9)
  ];

  /** Punta de flecha: un triángulo en `to`, en la dirección de la flecha. */
  function head(item: Arrow): string {
    const dx = item.to.x - item.from.x;
    const dy = item.to.y - item.from.y;
    const length = Math.hypot(dx, dy);
    const unit = { x: dx / length, y: dy / length };
    const base = at(item.to, unit, -HEAD.length);
    const side = { x: -unit.y, y: unit.x };
    const left = at(base, side, HEAD.half);
    const right = at(base, side, -HEAD.half);
    return `${item.to.x},${item.to.y} ${left.x},${left.y} ${right.x},${right.y}`;
  }

  /** El tramo de la flecha termina donde empieza la punta. */
  function shaftEnd(item: Arrow): Point {
    const length = Math.hypot(item.to.x - item.from.x, item.to.y - item.from.y);
    return at(item.from, { x: (item.to.x - item.from.x) / length, y: (item.to.y - item.from.y) / length }, length - HEAD.length + 1);
  }

  const motionStart = at(at(contact, OUT, CAR.height + 10), ALONG, CAR.width / 2 + 4);
  const motion = { from: motionStart, to: at(motionStart, ALONG, 28) };
  const thetaStart = { x: BOTTOM.x - THETA_RADIUS, y: BOTTOM.y };
  const thetaEnd = at(BOTTOM, backward, THETA_RADIUS);
  /** θ va dentro del ángulo, sobre su bisectriz. */
  const thetaLabel = at(BOTTOM, { x: -Math.cos(ANGLE / 2), y: -Math.sin(ANGLE / 2) }, THETA_RADIUS + 14);

  const LABEL = "Diagrama de cuerpo libre: un carro baja por una vía inclinada un ángulo θ. Actúan el peso P, vertical; la normal N, perpendicular a la vía; la rodadura f y el arrastre del aire F aire, a lo largo de la vía y contra el movimiento.";
</script>

<svg class="force-diagram" viewBox="0 0 260 {Math.ceil(BOTTOM.y) + 8}" role="img" aria-label={LABEL}>
  <polygon class="ground" points="{TOP.x},{TOP.y} {BOTTOM.x},{BOTTOM.y} {TOP.x},{BOTTOM.y}" />
  <line class="track" x1={TOP.x} y1={TOP.y} x2={BOTTOM.x} y2={BOTTOM.y} />
  <path class="theta" d="M {thetaStart.x} {thetaStart.y} A {THETA_RADIUS} {THETA_RADIUS} 0 0 1 {thetaEnd.x} {thetaEnd.y}" />
  <text class="symbol muted" x={thetaLabel.x} y={thetaLabel.y} text-anchor="middle" dominant-baseline="middle">θ</text>

  <rect
    class="car"
    x={center.x - CAR.width / 2}
    y={center.y - CAR.height / 2}
    width={CAR.width}
    height={CAR.height}
    rx="5"
    transform="rotate({SLOPE_DEG} {center.x} {center.y})"
  />

  <line class="motion" x1={motion.from.x} y1={motion.from.y} x2={motion.to.x} y2={motion.to.y} />
  <text class="symbol muted" x={motion.to.x + 2} y={motion.to.y - 6}>v</text>

  {#each ARROWS as item (item.id)}
    {@const end = shaftEnd(item)}
    <g style:color={color(item.id)}>
      <line class="shaft" x1={item.from.x} y1={item.from.y} x2={end.x} y2={end.y} />
      <polygon class="head" points={head(item)} />
      <text class="symbol" x={item.labelAt.x} y={item.labelAt.y} text-anchor="middle" dominant-baseline="middle">{item.label}{#if item.sub}<tspan class="sub" dy="3">{item.sub}</tspan>{/if}</text>
    </g>
  {/each}
</svg>

<style>
  .force-diagram {
    display: block;
    width: 100%;
    max-width: 300px;
    height: auto;
    margin: var(--space-2) auto 0;
  }

  .ground {
    fill: var(--surface-muted);
  }

  .track {
    stroke: var(--border-strong);
    stroke-width: 3;
    stroke-linecap: round;
  }

  .theta {
    fill: none;
    stroke: var(--muted);
    stroke-width: 1.2;
  }

  .car {
    fill: var(--primary-soft);
    stroke: var(--primary);
    stroke-width: 1.5;
  }

  .motion {
    stroke: var(--muted);
    stroke-width: 1.2;
    stroke-dasharray: 3 3;
  }

  .shaft {
    stroke: currentColor;
    stroke-width: 2.4;
    stroke-linecap: round;
  }

  .head {
    fill: currentColor;
  }

  .symbol {
    fill: currentColor;
    font-family: var(--font-sans);
    font-size: 13px;
    font-style: italic;
    font-weight: 700;
  }

  .symbol.muted {
    fill: var(--muted);
  }

  .sub {
    font-size: 9px;
    font-style: normal;
  }
</style>
