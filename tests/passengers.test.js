import { describe, test, expect } from "vitest";
import {
  SEATS_PER_CART,
  MAX_TRAIN_CARS,
  MAX_PASSENGERS,
  CART_MASS,
  DEFAULT_PASSENGER_MASS,
  createPassenger,
  resizePassengers,
  calculateCartCount,
  calculateTotalMass
} from "../src/game/passengers.ts";
import { SEATS_PER_CART as DRAWN_SEATS_PER_CART, CART, seatPlacement } from "../src/ui/renderer/train.js";

/** Lo que distingue a un pasajero a la vista. */
const look = passenger => [passenger.skin, passenger.hair, passenger.hairStyle, passenger.shirt, passenger.shirtStyle, passenger.accessory].join();

describe("Pasajeros y asientos", () => {
  test("cada carro lleva 4 pasajeros, y el dibujo usa los mismos asientos", () => {
    expect(SEATS_PER_CART).toBe(4);
    expect(DRAWN_SEATS_PER_CART).toBe(SEATS_PER_CART);
  });

  test("se pueden llenar todos los carros: hasta 6 × 4 = 24 pasajeros", () => {
    const full = resizePassengers([createPassenger(1)], MAX_TRAIN_CARS * SEATS_PER_CART);

    expect(MAX_PASSENGERS).toBe(24);
    expect(full).toHaveLength(24);
    expect(calculateCartCount(full)).toBe(MAX_TRAIN_CARS);
    expect(resizePassengers(full, 30)).toHaveLength(24);
  });

  test("4 pasajeros entran en un carro y el quinto pide el segundo", () => {
    expect(calculateCartCount(resizePassengers([], 4))).toBe(1);
    expect(calculateCartCount(resizePassengers([], 5))).toBe(2);
  });

  test("los pasajeros que se agregan no son copias de los primeros cuatro", () => {
    const people = resizePassengers([], 16);

    expect(people.slice(0, 4).map(person => person.name)).toEqual(["Ana", "Luis", "Sofía", "Mateo"]);
    expect(new Set(people.map(person => person.name)).size).toBe(16);
    expect(new Set(people.map(look)).size).toBe(16);
    expect(people.slice(4).every(person => person.mass === DEFAULT_PASSENGER_MASS)).toBe(true);
  });

  test("agregar pasajeros conserva a los que ya estaban", () => {
    const edited = [{ ...createPassenger(1), name: "Dylan", mass: 90 }];

    expect(resizePassengers(edited, 8)[0]).toMatchObject({ name: "Dylan", mass: 90 });
    expect(resizePassengers(edited, 8)[4]).toEqual(resizePassengers([], 8)[4]);
  });

  test("la masa de un tren lleno suma los 6 carros y los 24 pasajeros", () => {
    const full = resizePassengers([], 24);
    const riders = full.reduce((total, person) => total + person.mass, 0);

    expect(calculateTotalMass(full)).toBe(6 * CART_MASS + riders);
  });

  test("en el dibujo, los dos primeros van del lado visible, uno por fila, y los otros dos detrás de ellos", () => {
    expect([0, 1, 2, 3].map(seatPlacement)).toEqual([
      { x: -CART.seatOffset, far: false },
      { x: CART.seatOffset, far: false },
      { x: -CART.seatOffset, far: true },
      { x: CART.seatOffset, far: true }
    ]);
  });
});
