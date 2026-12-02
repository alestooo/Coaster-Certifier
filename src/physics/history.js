/**
 * Búsqueda por tiempo en un historial de estados ordenado por `time`.
 */

/**
 * Índice de la última muestra con `time ≤ t`, por búsqueda binaria (0 si el
 * instante es anterior a la primera o el historial está vacío).
 * @param {ReadonlyArray<{time: number}>} history
 * @param {number} time Instante (s).
 * @returns {number}
 */
export function timeIndex(history, time) {
  let low = 0;
  let high = history.length - 1;
  if (high <= 0 || time >= history[high].time) return Math.max(0, high);

  while (low < high) {
    const middle = (low + high + 1) >> 1;
    if (history[middle].time <= time) low = middle;
    else high = middle - 1;
  }
  return low;
}
