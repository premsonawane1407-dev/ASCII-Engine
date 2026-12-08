/**
 * Cell sizes finer than Asciify allows.
 *
 * Asciify's smallest character cell is 3 logical pixels (its settings normaliser clamps anything smaller). A cell is
 * measured in pixels of the *output*, so a cell of 1 px on a 1100 px preview is the same grid as a 3 px cell on a
 * 3300 px output. ASCII Engine therefore reaches finer cells by rendering at a higher internal resolution:
 *
 *   user cell v ≥ 3  →  Asciify cell v,  detail 1          (nothing changes)
 *   user cell v < 3  →  Asciify cell 3,  detail 3 / v      (output is `detail` × larger, same picture, more characters)
 *
 * The document stores Asciify's cell size and the detail factor; the user-facing value is `cellSize / detail`.
 */

/** Smallest cell Asciify accepts, in logical pixels of its output. */
export const ASCIIFY_MIN_CELL = 3;
/** Largest internal resolution multiplier: cell size 1. */
export const MAX_DETAIL = 3;
/** Smallest user-facing cell size. */
export const MIN_USER_CELL = ASCIIFY_MIN_CELL / MAX_DETAIL;
export const MAX_USER_CELL = 60;

const clampDetail = (d: number): number => (Number.isFinite(d) ? Math.min(MAX_DETAIL, Math.max(1, d)) : 1);

/** A user-facing cell size (px relative to the preview) → the Asciify cell size and the internal resolution factor. */
export function splitCell(v: number): { cellSize: number; detail: number } {
  const cell = Math.min(MAX_USER_CELL, Math.max(MIN_USER_CELL, Number.isFinite(v) ? v : ASCIIFY_MIN_CELL));
  if (cell >= ASCIIFY_MIN_CELL) return { cellSize: Math.round(cell), detail: 1 };
  return { cellSize: ASCIIFY_MIN_CELL, detail: clampDetail(ASCIIFY_MIN_CELL / cell) };
}

/** The user-facing cell size for a stored Asciify cell size and detail factor. */
export const userCell = (cellSize: number, detail: number): number => {
  const v = cellSize / clampDetail(detail);
  return Math.round(v * 100) / 100;
};

export const normalizeDetail = clampDetail;
