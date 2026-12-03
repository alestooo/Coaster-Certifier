/** Créditos de la app: integrantes del grupo y datos del curso. */

export interface CourseFact {
  label: string;
  value: string;
}

export interface Credits {
  app: string;
  project: string;
  group: string;
  team: readonly string[];
  course: readonly CourseFact[];
}

export const CREDITS: Credits = Object.freeze({
  app: "Coaster-Certifier",
  project: "Proyecto 1: Certificador de montaña rusa",
  group: "Grupo A",
  team: Object.freeze(["Alejandro Soto Víquez", "Dylan Josué Chaves Hernández", "Minor Andrés Mora Vargas"]),
  course: Object.freeze([
    { label: "Universidad", value: "Universidad CENFOTEC · Escuela de Fundamentos" },
    { label: "Curso", value: "Física I · FUN-18 · FCV1" },
    { label: "Período", value: "2026-C3" },
    { label: "Docente", value: "Andrés Castro Núñez" }
  ])
});

/** Con cuatro palabras o más, los dos últimos son los apellidos; con menos, la segunda palabra es el apellido. */
const TWO_SURNAMES_MIN_WORDS = 4;

/** Iniciales del primer nombre y del primer apellido («Dylan Josué Chaves Hernández» → «DC»). */
export function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "";
  if (words.length === 1) return words[0][0].toUpperCase();
  const surname = words.length >= TWO_SURNAMES_MIN_WORDS ? words[words.length - 2] : words[1];
  return (words[0][0] + surname[0]).toUpperCase();
}
