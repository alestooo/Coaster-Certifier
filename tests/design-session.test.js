import { describe, test, expect, beforeEach, afterEach, vi } from "vitest";
import { DesignSession, sameRevision } from "../src/lib/design-session.svelte.ts";
import { createPassenger, calculateTotalMass, resizePassengers, CART_MASS, MAX_TRAIN_CARS } from "../src/game/passengers.ts";
import { DEFAULT_CONFIG } from "../src/physics/index.js";
import { designKey } from "../src/lib/design-key.ts";

/** Pausa del commit (120 ms) más un margen. */
const AFTER_COMMIT_MS = 130;
/** Pausa tras la cual una serie de cambios cuenta como un paso de deshacer (600 ms) más un margen. */
const AFTER_SETTLE_MS = 700;

function newSession(input = {}) {
  return new DesignSession({ ...DEFAULT_CONFIG, mapId: "reference", ...input }, [createPassenger(1), createPassenger(2)]);
}

describe("Sesión de diseño", () => {
  let session;

  beforeEach(() => {
    vi.useFakeTimers();
    session = newSession();
  });

  afterEach(() => {
    session.destroy();
    vi.useRealTimers();
  });

  test("el borrador resuelto tiene la clave del diseño confirmado: al empezar, tras un cambio, al aplicar y al deshacer", () => {
    // El panel del optimizador compara esas dos claves para saber si lo que muestra es del diseño que se ve.
    const same = () => designKey(session.preview.config) === designKey(session.config);
    expect(same()).toBe(true);

    session.patch({ brakingLength: 30 });
    expect(same()).toBe(false);
    vi.advanceTimersByTime(AFTER_COMMIT_MS);
    expect(same()).toBe(true);

    session.applyRecommendation({ ...session.config, initialHeight: session.config.initialHeight - 1 });
    expect(same()).toBe(true);
    session.undo();
    expect(same()).toBe(true);
    expect(session.config.brakingLength).toBe(30);
  });

  test("un cambio se simula tras 120 ms", () => {
    // Act
    session.patch({ brakingLength: 30 });
    const before = session.config.brakingLength;
    vi.advanceTimersByTime(AFTER_COMMIT_MS);

    // Assert
    expect(before).toBe(DEFAULT_CONFIG.brakingLength);
    expect(session.config.brakingLength).toBe(30);
  });

  test("la versión cambia al aplicar, con un cambio aún sin registrar, al deshacer y al rehacer", () => {
    // Arrange
    const start = session.revision;

    // Act
    session.applyRecommendation({ ...session.draft, brakingLength: 30 });
    const applied = session.revision;
    session.patch({ brakingLength: 31 });
    const pending = session.revision;
    session.undo();
    const undone = session.revision;
    session.redo();

    // Assert
    expect(sameRevision(applied, start)).toBe(false);
    // Antes de los 120 ms del commit: «Deshacer» del aviso ya no puede deshacer otra cosa.
    expect(sameRevision(pending, applied)).toBe(false);
    expect(sameRevision(undone, pending)).toBe(false);
    expect(sameRevision(session.revision, undone)).toBe(false);
    // Sin cambios en el medio, el sello es el mismo.
    expect(sameRevision(session.revision, session.revision)).toBe(true);
  });

  test("un valor fuera de rango deja el último diseño válido y explica el error", () => {
    // Act
    session.patch({ loopHeight: 500 });
    vi.advanceTimersByTime(AFTER_COMMIT_MS);

    // Assert
    expect(session.errorField).toBe("loopHeight");
    expect(session.errorMessage).toMatch(/Altura del loop/);
    expect(session.config.loopHeight).toBe(DEFAULT_CONFIG.loopHeight);
  });

  test("varios cambios seguidos se deshacen en un solo paso", () => {
    // Arrange
    for (const brakingLength of [70, 60, 50]) {
      session.patch({ brakingLength });
      vi.advanceTimersByTime(50);
    }
    vi.advanceTimersByTime(AFTER_SETTLE_MS);

    // Act
    session.undo();

    // Assert
    expect(session.config.brakingLength).toBe(DEFAULT_CONFIG.brakingLength);
    expect(session.canRedo).toBe(true);
  });

  test("loadTemplate cambia el recorrido, conserva las masas y se puede deshacer", () => {
    // Arrange
    const massBefore = session.config.mass;

    // Act
    session.loadTemplate("loop");
    const afterLoad = session.config.mapId;
    session.undo();

    // Assert
    expect(afterLoad).toBe("loop");
    expect(session.config.mass).toBe(massBefore);
    expect(session.config.mapId).toBe("reference");
  });

  test("el trazado del anexo se carga con los valores del anexo", () => {
    // Arrange: partir de otro trazado con valores cambiados.
    session.loadTemplate("loop");
    session.patch({ initialHeight: 18, brakingLength: 120 });

    // Act
    session.loadTemplate("reference");

    // Assert
    expect(session.config).toMatchObject({
      mapId: "reference",
      initialHeight: 30,
      trackWidth: 320,
      loopHeight: 21.5,
      loopTopRadius: 5,
      hillHeight: 10,
      hillCrestRadius: 55,
      brakingLength: 60
    });
  });

  test("los frenos y la fricción fijados por el anexo no pasan al trazado siguiente (pendiente 113)", () => {
    // Arrange: la sesión arranca en el anexo (a_f 6) y se cambian frenos y fricción
    session.patch({ brakeMode: "spring", springConstant: 9000, friction: 0.05, airDragArea: 1 });

    // Act
    session.loadTemplate("slope");

    // Assert: cada trazado carga su diseño; lo que la plantilla no fija sale de la librería
    expect(session.config).toMatchObject({
      mapId: "slope",
      brakeMode: DEFAULT_CONFIG.brakeMode,
      brakeDeceleration: DEFAULT_CONFIG.brakeDeceleration,
      springConstant: DEFAULT_CONFIG.springConstant,
      springDamping: DEFAULT_CONFIG.springDamping,
      maxCompression: DEFAULT_CONFIG.maxCompression,
      friction: DEFAULT_CONFIG.friction,
      airDragArea: DEFAULT_CONFIG.airDragArea
    });
  });

  test("cambiar de trazado conserva las reglas (límites de fuerza g y modelo de contacto)", () => {
    session.patch({ maxLoad: 4, contactModel: "safety-wheels" });

    session.loadTemplate("valley");

    expect(session.config).toMatchObject({ mapId: "valley", maxLoad: 4, contactModel: "safety-wheels" });
  });

  test("la masa total suma carritos y pasajeros", () => {
    expect(session.config.mass).toBe(calculateTotalMass([createPassenger(1), createPassenger(2)]));
  });

  test("cambiar la cantidad de pasajeros ajusta masas y carritos", () => {
    // Arrange
    const three = [1, 2, 3].map(id => createPassenger(id));

    // Act
    session.setPassengers(three);
    vi.advanceTimersByTime(AFTER_COMMIT_MS);

    // Assert
    expect(session.masses).toHaveLength(3);
    expect(session.config.mass).toBe(calculateTotalMass(three));
  });

  test("se pueden elegir más carros que los que piden los pasajeros: los vacíos suman su masa y se deshace", () => {
    // Act: dos pasajeros (un carro) en un tren de cinco.
    session.setTrainCars(5);
    vi.advanceTimersByTime(AFTER_SETTLE_MS);

    // Assert
    expect(session.cartCount).toBe(5);
    expect(session.config.trainCars).toBe(5);
    expect(session.config.mass).toBe(5 * CART_MASS + session.masses.reduce((sum, mass) => sum + mass, 0));

    session.undo();
    expect(session.config.trainCars).toBe(1);
  });

  test("los pasajeros nunca quedan sin asiento: con más pasajeros el tren crece aunque se haya elegido menos", () => {
    session.setTrainCars(1);
    session.setPassengers(resizePassengers([], 5));
    vi.advanceTimersByTime(AFTER_COMMIT_MS);

    expect(session.cartCount).toBe(2);
    expect(session.config.trainCars).toBe(2);
  });

  test("con 6 carros se sientan los 24 pasajeros y la masa los suma a todos", () => {
    const full = resizePassengers([], 24);

    session.setTrainCars(6);
    session.setPassengers(full);
    vi.advanceTimersByTime(AFTER_COMMIT_MS);

    expect(session.cartCount).toBe(6);
    expect(session.config.trainCars).toBe(6);
    expect(session.config.mass).toBe(calculateTotalMass(full));
  });

  test("la cantidad de carros elegida se recorta al rango del taller", () => {
    session.setTrainCars(40);
    vi.advanceTimersByTime(AFTER_COMMIT_MS);
    expect(session.cartCount).toBe(MAX_TRAIN_CARS);

    session.setTrainCars(0);
    vi.advanceTimersByTime(AFTER_COMMIT_MS);
    expect(session.cartCount).toBe(1);
  });

  test("la vista previa refleja el borrador antes del commit y es null si es inválido", () => {
    // Act
    session.patch({ brakingLength: 30 });
    const valid = session.preview;
    session.patch({ loopHeight: 500 });
    const invalid = session.preview;

    // Assert
    expect(valid.config.brakingLength).toBe(30);
    expect(valid.track.endX - valid.track.brakeX).toBeCloseTo(30, 9);
    expect(invalid).toBeNull();
    expect(session.config.brakingLength).toBe(DEFAULT_CONFIG.brakingLength);
  });

  test("un gesto con pausas largas cuenta como un solo paso de deshacer", () => {
    // Arrange
    session.beginGesture();
    session.patch({ brakingLength: 72 });
    vi.advanceTimersByTime(AFTER_SETTLE_MS);
    session.patch({ brakingLength: 60 });
    vi.advanceTimersByTime(AFTER_SETTLE_MS);
    session.endGesture();

    // Act
    session.undo();

    // Assert
    expect(session.config.brakingLength).toBe(DEFAULT_CONFIG.brakingLength);
  });

  test("dos gestos seguidos, aunque estén a menos de 600 ms, son dos pasos", () => {
    // Arrange
    session.beginGesture();
    session.patch({ brakingLength: 70 });
    session.endGesture();
    vi.advanceTimersByTime(100);
    session.beginGesture();
    session.patch({ brakingLength: 50 });
    session.endGesture();

    // Act
    session.undo();

    // Assert
    expect(session.config.brakingLength).toBe(70);
  });

  test("dos cambios discretos del trazado (agregar y borrar) seguidos son dos pasos de deshacer", () => {
    // Arrange: agregar un punto y enseguida borrarlo, a menos de 600 ms.
    const original = session.config.track;
    const added = [...original.slice(0, -1), { type: "point", x: original.at(-1).x - 6, y: 0 }, original.at(-1)];
    session.setTrack(added, { step: true });
    vi.advanceTimersByTime(50);
    session.setTrack(original, { step: true });

    // Act
    session.undo();

    // Assert
    expect(session.config.track).toHaveLength(original.length + 1);
    session.undo();
    expect(session.config.track).toHaveLength(original.length);
  });

  test("una manija descarta un valor inválido de otro campo en lugar de quedar bloqueada", () => {
    // Arrange: n_máx fuera de rango escrito en el panel de reglas.
    session.patch({ maxLoad: 50 });
    vi.advanceTimersByTime(AFTER_COMMIT_MS);
    const blocked = session.errorField;

    // Act
    session.patch({ brakingLength: 60 }, { discardInvalid: true });
    vi.advanceTimersByTime(AFTER_COMMIT_MS);

    // Assert
    expect(blocked).toBe("maxLoad");
    expect(session.errorField).toBe("");
    expect(session.config.brakingLength).toBe(60);
    expect(session.config.maxLoad).toBe(DEFAULT_CONFIG.maxLoad);
  });

  describe("reproducción", () => {
    /** Espera a que el auditor (en el hilo principal: Node no tiene Worker) entregue el recorrido del diseño vigente. */
    const audited = () => vi.waitFor(() => expect(session.playback.ready).toBe(true));

    /** Reproduce un poco, para que el cabezal no esté en A. */
    async function playing() {
      await audited();
      session.playback.play();
      session.playback.tick(0.05);
      expect(session.playback.time).toBeGreaterThan(0);
    }

    test("el reproductor recorre la auditoría del diseño vigente", async () => {
      await audited();

      expect(session.playback.duration).toBe(session.audit.result.history.at(-1).time);
      expect(session.playback.viewState.distance).toBe(0);
    });

    test("cambiar el diseño mientras se reproduce vuelve el cabezal a A y pausa", async () => {
      await playing();

      session.patch({ brakingLength: 30 });
      expect(session.playback.playing).toBe(false);
      vi.advanceTimersByTime(AFTER_COMMIT_MS);

      expect(session.playback.time).toBe(0);
    });

    test("deshacer mientras se reproduce también vuelve el cabezal a A y pausa", async () => {
      session.patch({ brakingLength: 30 });
      vi.advanceTimersByTime(AFTER_SETTLE_MS);
      await playing();

      session.undo();

      expect(session.config.brakingLength).toBe(DEFAULT_CONFIG.brakingLength);
      expect(session.playback.playing).toBe(false);
      expect(session.playback.time).toBe(0);
    });

    test("cargar un escenario mientras se reproduce también vuelve el cabezal a A y pausa", async () => {
      await playing();

      session.loadScenario("circular-loop");

      expect(session.playback.playing).toBe(false);
      expect(session.playback.time).toBe(0);
    });

    test("mientras el diseño se audita, el reproductor no está listo", async () => {
      await audited();

      session.patch({ brakingLength: 30 });
      vi.advanceTimersByTime(AFTER_COMMIT_MS);

      expect(session.playback.ready).toBe(false);
      expect(session.playback.viewState).toBeNull();
      await audited();
      expect(JSON.parse(session.audit.result.key).brakingLength).toBe(30);
    });
  });

  test("aplicar una corrección con una masa inválida no la aplica, no registra un paso y lo informa", () => {
    // Arrange: un paso registrado y después un pasajero fuera de rango.
    session.applyRecommendation({ ...session.draft, brakingLength: 31 });
    vi.advanceTimersByTime(AFTER_SETTLE_MS);
    session.setPassengerMass(0, 900);
    vi.advanceTimersByTime(AFTER_COMMIT_MS);
    const before = session.revision;

    // Act
    const applied = session.applyRecommendation({ ...session.draft, brakingLength: 40 });

    // Assert
    expect(applied).toBe(false);
    expect(session.config.brakingLength).toBe(31);
    // La corrección no queda pendiente en el borrador para colarse al arreglar la masa.
    expect(session.draft.brakingLength).toBe(31);
    // «Deshacer» de un aviso no tendría nada propio que deshacer: el sello es el mismo.
    expect(sameRevision(session.revision, before)).toBe(true);
    expect(session.errorField).toBe("mass");
  });

  test("aplicar una corrección válida devuelve verdadero", () => {
    expect(session.applyRecommendation({ ...session.draft, brakingLength: 31 })).toBe(true);
  });

  test("con una masa inválida no hay vista previa", () => {
    // Act
    session.setPassengerMass(0, 5);

    // Assert
    expect(session.preview).toBeNull();
  });

  test("los pasajeros de un diseño auditado no cambian aunque después se edite uno con una masa inválida", () => {
    // Arrange
    const audited = designKey(session.config);
    const masses = session.passengers.map(passenger => passenger.mass);

    // Act
    session.setPassengerMass(0, 200);
    vi.advanceTimersByTime(AFTER_COMMIT_MS);

    // Assert
    expect(session.passengers[0].mass).toBe(200);
    expect(session.passengersFor(audited).map(passenger => passenger.mass)).toEqual(masses);
  });

  test("cada diseño auditado recuerda sus propios pasajeros", () => {
    // Arrange
    const first = designKey(session.config);

    // Act
    session.setPassengers([1, 2, 3].map(id => createPassenger(id)));
    vi.advanceTimersByTime(AFTER_COMMIT_MS);
    const second = designKey(session.config);

    // Assert
    expect(second).not.toBe(first);
    expect(session.passengersFor(first)).toHaveLength(2);
    expect(session.passengersFor(second)).toHaveLength(3);
  });
});
