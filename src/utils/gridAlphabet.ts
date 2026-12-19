/**
 * A recreation of Theo van Doesburg's 1919 alphabet: capitals built on a
 * 5 × 5 grid with one-cell strokes, transcribed from a printed specimen.
 *
 * Glyphs are rows of `#` (ink) and `.` (paper), top to bottom. Most use the
 * 5 × 5 grid. A few (B, D, Q, V, X) step by half a cell in the original —
 * inset stems with protruding bars or feet — so they are written at double
 * resolution: 10 rows of 10 half-cells. Rows past the last grid row are a
 * descender (Q's tail) and hang below the baseline.
 */

/** Height of a glyph in grid cells, baseline to cap height. */
export const GRID_ROWS = 5;
/** Space between letters, in cells. */
export const LETTER_GAP = 1;
/** Space for a word break, in cells (replaces the letter gap). */
export const WORD_GAP = 3;

const r = (row: string, times: number) => Array<string>(times).fill(row);

export const GRID_GLYPHS: Readonly<Record<string, readonly string[]>> = {
  A: ["#####", "#...#", "#####", "#...#", "#...#"],
  B: [
    ...r("##########", 2),
    ...r(".##.....##", 2),
    ...r(".#########", 2),
    ...r(".##.....##", 2),
    ...r("##########", 2),
  ],
  C: ["#####", "#....", "#....", "#....", "#####"],
  D: [
    ...r("##########", 2),
    ...r(".##.....##", 6),
    ...r("##########", 2),
  ],
  E: ["#####", "#....", "#####", "#....", "#####"],
  F: ["#####", "#....", "#####", "#....", "#...."],
  G: ["#####", "#....", "#..##", "#...#", "#####"],
  H: ["#...#", "#...#", "#####", "#...#", "#...#"],
  I: ["#", "#", "#", "#", "#"],
  J: ["....#", "....#", "....#", "....#", "#####"],
  K: ["#...#", "#...#", "#####", "#..#.", "#..#."],
  L: ["#....", "#....", "#....", "#....", "#####"],
  M: ["#####", "#.#.#", "#.#.#", "#.#.#", "#.#.#"],
  N: ["#####", "#...#", "#...#", "#...#", "#...#"],
  O: ["#####", "#...#", "#...#", "#...#", "#####"],
  P: ["#####", "#...#", "#####", "#....", "#...."],
  Q: [
    ...r("##########", 2),
    ...r("##......##", 5),
    "##..##..##",
    ...r("##########", 2),
    "....##....", // tail, below the baseline
  ],
  R: ["#####", "#...#", "#####", "#..#.", "#..#."],
  S: ["#####", "#....", "#####", "....#", "#####"],
  T: ["#####", "..#..", "..#..", "..#..", "..#.."],
  U: ["#...#", "#...#", "#...#", "#...#", "#####"],
  V: [
    ...r("###....###", 2),
    ...r(".##....##.", 6),
    ...r(".########.", 2),
  ],
  W: ["#.#.#", "#.#.#", "#.#.#", "#.#.#", "#####"],
  X: [
    ...r("####..####", 2),
    ...r("..##..##..", 2),
    ...r("..######..", 2),
    ...r("..##..##..", 2),
    ...r("####..####", 2),
  ],
  Y: ["#...#", "#...#", "#####", "....#", "#####"],
  Z: ["#####", "....#", "#####", "#....", "#####"],
};

/** Subdivisions per cell: 1 for a 5-row glyph, 2 for a 10-row one. */
const resolutionOf = (glyph: readonly string[]) =>
  glyph.length >= GRID_ROWS * 2 ? 2 : 1;

export const hasGridGlyphs = (text: string) =>
  [...text.toUpperCase()].every(ch => ch === " " || ch in GRID_GLYPHS);

export interface GridLayout {
  /** SVG path data in cell units; y = 0 is cap height, y = GRID_ROWS the baseline. */
  path: string;
  /** Advance width of the whole string, in cells. */
  width: number;
}

/**
 * Lays out `text` (case-insensitive) as one SVG path. Horizontal runs are
 * merged so the path stays short; drawing every cell in a single path keeps
 * adjacent cells free of anti-aliasing seams.
 */
export function layoutGridText(text: string): GridLayout {
  const parts: string[] = [];
  const chars = [...text.toUpperCase()];
  let x = 0;

  chars.forEach((ch, i) => {
    if (ch === " ") {
      x += WORD_GAP - LETTER_GAP;
      return;
    }
    const glyph = GRID_GLYPHS[ch];
    if (!glyph) {
      throw new Error(`gridAlphabet: no glyph for "${ch}" in "${text}"`);
    }
    const res = resolutionOf(glyph);
    const unit = 1 / res;
    glyph.forEach((row, y) => {
      let start = -1;
      for (let c = 0; c <= row.length; c++) {
        const filled = row[c] === "#";
        if (filled && start < 0) start = c;
        if (!filled && start >= 0) {
          const w = (c - start) * unit;
          parts.push(`M${x + start * unit} ${y * unit}h${w}v${unit}h${-w}z`);
          start = -1;
        }
      }
    });
    x += glyph[0].length * unit + (i < chars.length - 1 ? LETTER_GAP : 0);
  });

  return { path: parts.join(""), width: x };
}
