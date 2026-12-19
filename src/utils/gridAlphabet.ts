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

/** Thinnest stroke `layoutGridText` will draw, in cells. */
export const MIN_GRID_WEIGHT = 0.15;

const round = (n: number) => Math.round(n * 1e4) / 1e4;

/**
 * Lays out `text` (case-insensitive) as one SVG path. Horizontal runs are
 * merged so the path stays short; drawing every cell in a single path keeps
 * adjacent cells free of anti-aliasing seams.
 *
 * `weight` is the stroke thickness in cells: 1 is the original alphabet,
 * lower is lighter. A lighter glyph is the original eroded evenly from every
 * edge, then scaled back out so cap height and letter widths are unchanged:
 * only strokes thin and counters open. (A one-cell-wide glyph, I, keeps its
 * stroke and narrows instead.) Half-cell details, such as Q's tail, vanish
 * below a weight of about 0.55.
 */
export function layoutGridText(text: string, weight = 1): GridLayout {
  const s = Math.min(1, Math.max(MIN_GRID_WEIGHT, weight));
  // Erode by d, then scale by k about the glyph's top-left: solving
  // (1 - 2d)·k = s with k = R / (R - 2d) keeps a full-height glyph R tall.
  const d = (GRID_ROWS * (1 - s)) / (2 * (GRID_ROWS - s));
  const k = GRID_ROWS / (GRID_ROWS - 2 * d);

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
    const cols = glyph[0].length;

    if (d === 0) {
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
    } else {
      parts.push(...erodedGlyph(glyph, unit, d, k, x));
    }
    x += (cols * unit - 2 * d) * k + (i < chars.length - 1 ? LETTER_GAP : 0);
  });

  return { path: parts.join(""), width: round(x) };
}

/**
 * The glyph's ink shrunk by `d` on every side (a point stays inked when the
 * square of half-size `d` around it is all ink), as rectangles mapped
 * through x ↦ originX + (x − d)·k, y ↦ (y − d)·k. Every edge of the eroded
 * shape lies on an original cell edge ± d, so testing the centre of each
 * cell of that finer grid is exact.
 */
function erodedGlyph(
  glyph: readonly string[],
  unit: number,
  d: number,
  k: number,
  originX: number
): string[] {
  const cols = glyph[0].length;
  const rows = glyph.length;
  const lines = (n: number) => {
    const set = new Set<number>();
    for (let i = 0; i <= n; i++) {
      set.add(round(i * unit - d));
      set.add(round(i * unit + d));
    }
    return [...set].sort((a, b) => a - b);
  };
  const xs = lines(cols);
  const ys = lines(rows);
  const inked = (cx: number, cy: number) => {
    const c0 = Math.floor((cx - d) / unit);
    const c1 = Math.ceil((cx + d) / unit) - 1;
    const r0 = Math.floor((cy - d) / unit);
    const r1 = Math.ceil((cy + d) / unit) - 1;
    if (c0 < 0 || r0 < 0 || c1 >= cols || r1 >= rows) return false;
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) if (glyph[r][c] !== "#") return false;
    }
    return true;
  };
  const X = (v: number) => round(originX + (v - d) * k);
  const Y = (v: number) => round((v - d) * k);

  // Runs of inked cells per band of the finer grid; a band whose runs match
  // the one above extends it instead of starting new rectangles.
  const out: string[] = [];
  let open: { runs: string; top: number; spans: [number, number][] } | null =
    null;
  const flush = (bottom: number) => {
    if (!open) return;
    const y0 = Y(ys[open.top]);
    const h = round(Y(ys[bottom]) - y0);
    for (const [a, b] of open.spans) {
      const x0 = X(xs[a]);
      const w = round(X(xs[b]) - x0);
      out.push(`M${x0} ${y0}h${w}v${h}h${-w}z`);
    }
    open = null;
  };
  for (let j = 0; j < ys.length - 1; j++) {
    const cy = (ys[j] + ys[j + 1]) / 2;
    const spans: [number, number][] = [];
    let start = -1;
    for (let i = 0; i < xs.length; i++) {
      const on = i < xs.length - 1 && inked((xs[i] + xs[i + 1]) / 2, cy);
      if (on && start < 0) start = i;
      if (!on && start >= 0) {
        spans.push([start, i]);
        start = -1;
      }
    }
    const key = spans.join(";");
    if (open && open.runs === key) continue;
    flush(j);
    if (spans.length) open = { runs: key, top: j, spans };
  }
  flush(ys.length - 1);
  return out;
}
