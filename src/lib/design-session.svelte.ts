/**
 * Sesión de diseño del taller.
 *
 * Reúne el borrador editable, la validación, la auditoría en vivo, la
 * reproducción del recorrido auditado y el historial de deshacer. Cada
 * cambio pausa la reproducción, se valida y se audita tras una breve espera
 * (los arrastres se agrupan); un valor inválido nunca reemplaza al último
 * diseño válido. Al cambiar el diseño, el cabezal vuelve a A.
 */
import { resolveConfig, buildTrack, ConfigError, DEFAULT_CONFIG, mergeConfigPatch, copyElement } from "../physics/index.js";
import { mapTemplate } from "../game/maps";
import { Playback, type PlaybackSource } from "./playback.svelte";
import { LiveAudit } from "./live-audit.svelte";
import { designKey } from "./design-key";
import { createHistory, record, undo, redo, canUndo, canRedo, type DesignHistory } from "./design-history";
import { friendlyConfigMessage } from "./field-definitions";
import { scenarioConfig, type ScenarioId } from "../game/scenarios";
import type { MapId } from "../game/maps";
import {
  CART_MASS,
  MAX_TRAIN_CARS,
  DEFAULT_PASSENGER_MASS,
  MIN_PASSENGER_MASS,
  MAX_PASSENGER_MASS,
  calculateCartCount,
  type Passenger
} from "../game/passengers";
import type { ConfigInput, SimulationConfig, Track, TrackElement } from "./types";

/** Espera máxima entre un cambio y su simulación (ms): agrupa los arrastres. */
export const COMMIT_THROTTLE_MS = 120;
/** Pausa tras la cual una serie de cambios cuenta como un solo paso de deshacer (ms). */
export const HISTORY_SETTLE_MS = 600;
export const CART_MASS_LIMITS = [1, 10000] as const;
/** Diseños auditados cuyos pasajeros se recuerdan (los resultados en curso son pocos). */
const AUDITED_DESIGNS_KEPT = 32;

/**
 * Lo que se reinicia al cambiar de recorrido (cada trazado carga su diseño): la
 * forma, los frenos y el rozamiento. Lo que la plantilla no fija sale de la
 * librería; las reglas y las masas se conservan.
 */
const TEMPLATE_KEYS = [
  "initialHeight",
  "initialSpeed",
  "trackWidth",
  "loopHeight",
  "loopTopRadius",
  "hillHeight",
  "hillCrestRadius",
  "brakingLength",
  "customPoints",
  "brakeMode",
  "brakeDeceleration",
  "springConstant",
  "springDamping",
  "maxCompression",
  "friction",
  "airDragArea"
] as const;

interface Design {
  config: SimulationConfig;
  cartMass: number;
  passengers: Passenger[];
  /** Carros elegidos (el tren tiene al menos los que piden los pasajeros). */
  trainCars: number;
}

function copyConfig(source: SimulationConfig): SimulationConfig {
  return {
    ...source,
    customPoints: source.customPoints.map(point => ({ ...point })),
    // Sin definir mientras se vuelve a derivar de la forma vieja (ver mergeConfigPatch).
    track: source.track?.map(copyElement)
  };
}

function copyPassengers(source: readonly Passenger[]): Passenger[] {
  return source.map(passenger => ({ ...passenger }));
}

function templateDefaults(): Partial<SimulationConfig> {
  const defaults = DEFAULT_CONFIG as SimulationConfig;
  return Object.fromEntries(TEMPLATE_KEYS.map(key => [key, defaults[key]])) as Partial<SimulationConfig>;
}

/** Sello del diseño en pantalla (ver `DesignSession.revision`). */
export interface Revision {
  readonly present: unknown;
  readonly draft: SimulationConfig;
  readonly passengers: readonly Passenger[];
  readonly cartMass: number;
  readonly trainCars: number;
}

/** Dos sellos son del mismo diseño, sin cambios en el medio. */
export function sameRevision(a: Revision, b: Revision): boolean {
  return a.present === b.present && a.draft === b.draft && a.passengers === b.passengers && a.cartMass === b.cartMass && a.trainCars === b.trainCars;
}

export class DesignSession {
  readonly audit = new LiveAudit();

  /** Diseño vigente: el último válido, el que se audita y se reproduce. */
  config = $state.raw<SimulationConfig>(resolveConfig());
  track = $state.raw<Track>(buildTrack(this.config));

  /** El recorrido auditado del diseño vigente; null mientras se audita o si la auditoría falló. */
  #playbackSource = $derived.by((): PlaybackSource | null => {
    const result = this.audit.result;
    return result && result.key === designKey(this.config) ? { history: result.history, track: this.track } : null;
  });

  readonly playback = new Playback(() => this.#playbackSource);

  draft = $state.raw<SimulationConfig>(resolveConfig());
  cartMass = $state(CART_MASS);
  passengers = $state.raw<Passenger[]>([]);
  /** Carros elegidos; los que no tienen pasajeros van vacíos (suman su masa). */
  trainCars = $state(1);
  errorField = $state("");
  errorMessage = $state("");

  /**
   * Borrador construido al instante (sin esperar el commit) para que la pista
   * y las manijas sigan al puntero; null si el borrador no es válido.
   */
  preview = $derived.by((): { config: SimulationConfig; track: Track } | null => {
    try {
      this.#assertMasses();
      const config = resolveConfig({ ...this.draft, mass: this.#totalMass(), trainCars: this.cartCount });
      return { config, track: buildTrack(config) };
    } catch {
      return null;
    }
  });

  #history = $state.raw<DesignHistory<Design>>(createHistory<Design>({ config: resolveConfig(), cartMass: CART_MASS, passengers: [], trainCars: 1 }));
  #lastValid: Design;
  #commitTimer: ReturnType<typeof setTimeout> | null = null;
  #historyTimer: ReturnType<typeof setTimeout> | null = null;
  /** Durante un gesto (arrastre) los cambios se acumulan en un solo paso de deshacer. */
  #inGesture = $state(false);
  /**
   * Pasajeros de cada configuración pedida a la auditoría (por su clave): el
   * informe de un resultado lista los suyos, no los que se están editando.
   */
  #auditedPassengers = new Map<string, Passenger[]>();

  constructor(config: ConfigInput, passengers: readonly Passenger[]) {
    this.passengers = copyPassengers(passengers);
    this.config = resolveConfig({ ...config, mass: this.#totalMass() });
    this.track = buildTrack(this.config);
    this.draft = copyConfig(this.config);
    this.#lastValid = this.#snapshot(this.config);
    this.#history = createHistory(this.#lastValid);
    this.#requestAudit(this.config);
  }

  get masses(): number[] {
    return this.passengers.map(passenger => passenger.mass);
  }

  /** Carros del tren: los elegidos, o más si los pasajeros no entran. */
  get cartCount(): number {
    return Math.max(this.trainCars, calculateCartCount(this.passengers));
  }

  /**
   * Sello del diseño en pantalla: cambia con cada cambio del borrador, de los
   * pasajeros o del tren (aun antes de registrarse en el historial), al
   * deshacer y al rehacer. Un «Deshacer» que se ofreció para un sello solo
   * vale mientras siga siendo el mismo (`sameRevision`). Leído en un efecto,
   * lo sigue.
   */
  get revision(): Revision {
    return { present: this.#history.present, draft: this.draft, passengers: this.passengers, cartMass: this.cartMass, trainCars: this.trainCars };
  }

  get canUndo(): boolean {
    return canUndo(this.#history);
  }

  get canRedo(): boolean {
    return canRedo(this.#history);
  }

  /**
   * Modifica el borrador; se valida y simula tras `COMMIT_THROTTLE_MS`.
   * Con `discardInvalid` (manijas del lienzo), si otro campo quedó inválido
   * el cambio se aplica sobre el último diseño válido en lugar de bloquearse.
   */
  patch(partial: Partial<SimulationConfig>, options: { discardInvalid?: boolean } = {}): void {
    this.playback.pause();

    if (options.discardInvalid && this.errorMessage) {
      this.cartMass = this.#lastValid.cartMass;
      this.passengers = copyPassengers(this.#lastValid.passengers);
      this.draft = mergeConfigPatch(copyConfig(this.#lastValid.config), partial);
    } else {
      this.draft = mergeConfigPatch(this.draft, partial);
    }

    this.#scheduleCommit();
  }

  /**
   * Reemplaza el trazado por elementos (manijas, menú del elemento, panel del
   * elemento). Como las manijas, no se bloquea si otro campo quedó inválido.
   * Con `step` (agregar, borrar, poner o quitar un loop) es un paso de
   * deshacer propio aunque llegue enseguida de otro cambio.
   */
  setTrack(track: TrackElement[], options: { step?: boolean } = {}): void {
    if (options.step) this.#flushPending();
    this.patch({ track }, { discardInvalid: true });
    if (options.step) this.#commitAndRecord();
  }

  /** Hay un gesto en curso (un arrastre): el dictamen no se avisa hasta soltar. */
  get gesturing(): boolean {
    return this.#inGesture;
  }

  /** Empieza un gesto continuo: todo lo que cambie hasta `endGesture` es un solo paso de deshacer. */
  beginGesture(): void {
    this.#flushPending();
    this.#inGesture = true;
  }

  /** Termina el gesto: aplica lo pendiente y lo registra como un paso. */
  endGesture(): void {
    if (!this.#inGesture) return;

    this.#inGesture = false;
    if (this.#commitTimer) this.commitNow();
    if (this.#historyTimer) clearTimeout(this.#historyTimer);
    this.#historyTimer = null;
    this.#history = record(this.#history, this.#lastValid);
  }

  /** Valida el borrador ya mismo; devuelve si quedó aplicado. */
  commitNow(): boolean {
    this.#clearCommitTimer();
    return this.#commit();
  }

  /**
   * Cambia de recorrido con su diseño de la miniatura: la forma, los frenos y el rozamiento de la plantilla (el
   * anexo fija los suyos; las demás, los de la librería); conserva las reglas y las masas.
   */
  loadTemplate(mapId: MapId): void {
    this.#flushPending();
    this.playback.pause();
    // Cada trazado carga su propio diseño (el de su miniatura): el del anexo, con los valores del anexo.
    this.draft = copyConfig(resolveConfig(mergeConfigPatch(this.draft, { ...templateDefaults(), ...mapTemplate(mapId), mapId })));
    this.#commitAndRecord();
  }

  /** Carga un escenario de referencia de la librería con las masas por defecto. */
  loadScenario(id: ScenarioId): void {
    this.#flushPending();
    this.playback.pause();
    this.draft = copyConfig(resolveConfig(scenarioConfig(id)));
    this.cartMass = CART_MASS;
    this.passengers = this.passengers.map(passenger => ({ ...passenger, mass: DEFAULT_PASSENGER_MASS }));
    this.#commitAndRecord();
  }

  /**
   * Aplica un diseño propuesto (una corrección o una optimización) como un
   * paso propio de deshacer. Si no se puede simular (p. ej. hay una masa
   * fuera de rango) no cambia nada, ni siquiera el borrador, y devuelve false:
   * el motivo queda en `errorMessage`.
   */
  applyRecommendation(next: SimulationConfig): boolean {
    this.#flushPending();
    this.playback.pause();
    const previous = this.draft;
    this.draft = copyConfig(next);
    if (this.commitNow()) {
      this.#flushPending();
      return true;
    }

    this.draft = previous;
    return false;
  }

  /** Elige la cantidad de carros (entero entre 1 y MAX_TRAIN_CARS). */
  setTrainCars(value: number): void {
    this.playback.pause();
    this.trainCars = Number.isFinite(value) ? Math.min(MAX_TRAIN_CARS, Math.max(1, Math.round(value))) : 1;
    this.#scheduleCommit();
  }

  setCartMass(value: number): void {
    this.playback.pause();
    this.cartMass = value;
    this.#scheduleCommit();
  }

  setPassengerMass(index: number, value: number): void {
    this.playback.pause();
    this.passengers = this.passengers.map((passenger, position) => (position === index ? { ...passenger, mass: value } : passenger));
    this.#scheduleCommit();
  }

  /** Reemplaza a los pasajeros (cantidad, avatares y masas). */
  setPassengers(passengers: readonly Passenger[]): void {
    this.playback.pause();
    this.passengers = copyPassengers(passengers);
    this.#scheduleCommit();
  }

  undo(): void {
    this.#flushPending();
    if (!canUndo(this.#history)) return;
    this.#history = undo(this.#history);
    this.#restore(this.#history.present);
  }

  redo(): void {
    this.#flushPending();
    if (!canRedo(this.#history)) return;
    this.#history = redo(this.#history);
    this.#restore(this.#history.present);
  }

  destroy(): void {
    this.#clearCommitTimer();
    if (this.#historyTimer) clearTimeout(this.#historyTimer);
    this.#historyTimer = null;
    this.audit.destroy();
  }

  /** Los pasajeros con que se auditó la configuración de clave `auditKey` (la de `AuditResult.key`). */
  passengersFor(auditKey: string): readonly Passenger[] {
    return this.#auditedPassengers.get(auditKey) ?? this.#lastValid.passengers;
  }

  #requestAudit(config: SimulationConfig): void {
    const key = designKey(config);
    // Reinsertar la mueve al final: las más viejas se olvidan primero.
    this.#auditedPassengers.delete(key);
    this.#auditedPassengers.set(key, copyPassengers(this.passengers));
    for (const old of this.#auditedPassengers.keys()) {
      if (this.#auditedPassengers.size <= AUDITED_DESIGNS_KEPT) break;
      this.#auditedPassengers.delete(old);
    }
    this.audit.request(config);
  }

  #snapshot(config: SimulationConfig): Design {
    return { config: copyConfig(config), cartMass: this.cartMass, passengers: copyPassengers(this.passengers), trainCars: this.trainCars };
  }

  #totalMass(): number {
    return this.cartCount * this.cartMass + this.passengers.reduce((sum, passenger) => sum + passenger.mass, 0);
  }

  #assertMasses(): void {
    const [minCart, maxCart] = CART_MASS_LIMITS;
    const invalidCart = !Number.isFinite(this.cartMass) || this.cartMass < minCart || this.cartMass > maxCart;
    const invalidPassenger = this.passengers.some(
      ({ mass }) => !Number.isFinite(mass) || mass < MIN_PASSENGER_MASS || mass > MAX_PASSENGER_MASS
    );

    if (invalidCart || invalidPassenger) {
      throw new ConfigError(
        `Cada pasajero debe pesar entre ${MIN_PASSENGER_MASS} y ${MAX_PASSENGER_MASS} kg y cada carro entre ${minCart} y ${maxCart} kg.`,
        "mass"
      );
    }
  }

  #commit(): boolean {
    try {
      this.#assertMasses();

      const next = resolveConfig({ ...this.draft, mass: this.#totalMass(), trainCars: this.cartCount });
      const track = buildTrack(next);

      this.errorField = "";
      this.errorMessage = "";

      if (designKey(next) !== designKey(this.config)) {
        this.config = next;
        this.track = track;
        this.playback.reset();
      }

      this.#lastValid = this.#snapshot(next);
      this.#requestAudit(next);
      this.#scheduleHistory();
      return true;
    } catch (problem) {
      this.errorField = problem instanceof ConfigError ? problem.field : "";
      this.errorMessage =
        problem instanceof ConfigError
          ? friendlyConfigMessage(problem.field, problem.message)
          : problem instanceof Error
            ? problem.message
            : "Configuración inválida.";
      return false;
    }
  }

  /** Aplica el borrador y lo registra como un paso propio de deshacer. */
  #commitAndRecord(): void {
    if (this.commitNow()) this.#flushPending();
  }

  #scheduleCommit(): void {
    if (this.#commitTimer) return;

    this.#commitTimer = setTimeout(() => {
      this.#commitTimer = null;
      this.#commit();
    }, COMMIT_THROTTLE_MS);
  }

  #clearCommitTimer(): void {
    if (this.#commitTimer) clearTimeout(this.#commitTimer);
    this.#commitTimer = null;
  }

  #scheduleHistory(): void {
    if (this.#historyTimer) clearTimeout(this.#historyTimer);
    if (this.#inGesture) {
      this.#historyTimer = null;
      return;
    }

    this.#historyTimer = setTimeout(() => {
      this.#historyTimer = null;
      this.#history = record(this.#history, this.#lastValid);
    }, HISTORY_SETTLE_MS);
  }

  /** Cierra los cambios pendientes para que deshacer actúe sobre el último paso real. */
  #flushPending(): void {
    if (this.#commitTimer) this.commitNow();

    if (this.#historyTimer) {
      clearTimeout(this.#historyTimer);
      this.#historyTimer = null;
      this.#history = record(this.#history, this.#lastValid);
    }
  }

  #restore(design: Design): void {
    this.playback.pause();
    this.draft = copyConfig(design.config);
    this.cartMass = design.cartMass;
    this.passengers = copyPassengers(design.passengers);
    this.trainCars = design.trainCars;
    this.commitNow();
  }
}
