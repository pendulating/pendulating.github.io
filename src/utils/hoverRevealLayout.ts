/**
 * Placement planner for HoverReveal images that open *inside* the text.
 *
 * An open card is pinned at an exact spot in its paragraph (the "host").
 * Where it cuts into lines of text, the text wraps around it; below the
 * text it can sit anywhere: under its word, or next to another card.
 * Reveals stay open until clicked, so a host can hold several cards at
 * once. This module decides where they go. It re-creates the paragraph's
 * line breaking with Pretext (pure arithmetic over canvas-measured widths,
 * no DOM reflow) and simulates each candidate spot.
 *
 * - A card on lines of text must be against the column's edge, or against
 *   other cards there, since text can only wrap on one side of it: one
 *   placed mid-line would push the words beside it away, so the "moves no
 *   word" rule below rules it out. Below the text, nothing constrains x.
 * - A new card takes the spot nearest its word that overlaps no open card,
 *   leaves room for text, moves no word, and lets every open card keep its
 *   own spot.
 * - When text reflows (a card or note opens or closes, the column resizes),
 *   `layoutAll` re-places every card from where its word now falls, so open
 *   cards travel with their words.
 * - HoverReveal.astro pins the cards (absolutely positioned) and makes the
 *   text wrap with `exclusionBands`: stacks of floats down each side.
 *
 * Coordinates are px from the top-left of the host's content box.
 */
import {
  layoutNextRichInlineLineRange,
  prepareRichInline,
  type PreparedRichInline,
  type RichInlineCursor,
  type RichInlineItem,
} from "@chenglou/pretext/rich-inline";

// ———————————————————————————————————————————————————————————————————————
// Reading the host's inline content
// ———————————————————————————————————————————————————————————————————————

export interface TextBlock {
  /** Whether a `<br>` ends this block (it then takes at least one line). */
  brTerminated: boolean;
  items: RichInlineItem[];
  nodes: Text[];
  prepared: PreparedRichInline | null;
}

/** Subtrees whose text isn't part of the paragraph's flow. */
const SKIP_SELECTOR = ".hover-reveal__card, .hover-reveal-pin, .hover-reveal-band, svg, script, style";

function canvasFont(cs: CSSStyleDeclaration) {
  return `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
}

function letterSpacingPx(cs: CSSStyleDeclaration) {
  const v = parseFloat(cs.letterSpacing);
  return Number.isFinite(v) ? v : 0;
}

/**
 * Split the host's inline content into blocks at `<br>` elements, turning
 * each text node into a Pretext rich-inline item in its computed font.
 * Open text notes (glosses) are ordinary inline text, so they're included.
 */
export function collectBlocks(host: HTMLElement): TextBlock[] {
  const blocks: TextBlock[] = [];
  let current: TextBlock = { brTerminated: false, items: [], nodes: [], prepared: null };
  blocks.push(current);

  const walk = (node: Node) => {
    for (let child = node.firstChild; child; child = child.nextSibling) {
      if (child.nodeType === Node.TEXT_NODE) {
        const text = child.textContent ?? "";
        if (!text) continue;
        const cs = getComputedStyle(child.parentElement ?? host);
        current.items.push({ text, font: canvasFont(cs), letterSpacing: letterSpacingPx(cs) });
        current.nodes.push(child as Text);
      } else if (child instanceof HTMLBRElement) {
        current.brTerminated = true;
        current = { brTerminated: false, items: [], nodes: [], prepared: null };
        blocks.push(current);
      } else if (child instanceof HTMLElement && !child.matches(SKIP_SELECTOR)) {
        walk(child);
      }
    }
  };
  walk(host);

  for (const b of blocks) {
    b.prepared = b.items.some(i => i.text.trim()) ? prepareRichInline(b.items) : null;
  }
  return blocks;
}

/** A word's place in the blocks: its block and its items there. */
export interface Anchor {
  block: number;
  items: Set<number>;
}

export function anchorOf(blocks: TextBlock[], nodes: Text[]): Anchor | null {
  for (let b = 0; b < blocks.length; b++) {
    const items = new Set(nodes.map(n => blocks[b].nodes.indexOf(n)).filter(i => i >= 0));
    if (items.size) return { block: b, items };
  }
  return null;
}

// ———————————————————————————————————————————————————————————————————————
// Cards and the text they push aside
// ———————————————————————————————————————————————————————————————————————

export interface Metrics {
  width: number;
  lineHeight: number;
  /** Space between a card and text or another card. */
  gutter: number;
}

/** A pinned card's box (the card itself, without gutters). */
export interface CardBox {
  x: number;
  top: number;
  w: number;
  h: number;
}

/** Which edge a card's exclusion grows from: the nearer one. */
const sideOf = (c: CardBox, m: Metrics) => (c.x + c.w / 2 < m.width / 2 ? "left" : "right");

/** The band of each line a card takes from the text: from the card's far
 *  edge (plus gutter) to the column edge it's nearer, from its top to
 *  just below it. */
interface Exclusion {
  side: "left" | "right";
  top: number;
  bottom: number;
  /** How far it reaches in from its edge. */
  width: number;
}

function exclusionOf(c: CardBox, m: Metrics): Exclusion {
  const side = sideOf(c, m);
  return {
    side,
    top: c.top,
    bottom: c.top + c.h + m.gutter * 0.75,
    width: side === "left" ? c.x + c.w + m.gutter : m.width - c.x + m.gutter,
  };
}

/** How far each side's exclusions reach into the band [y0, y1). */
function intrusion(ex: Exclusion[], y0: number, y1: number) {
  let left = 0, right = 0;
  for (const e of ex) {
    if (y0 < e.bottom && y1 > e.top) {
      if (e.side === "left") left = Math.max(left, e.width);
      else right = Math.max(right, e.width);
    }
  }
  return { left, right };
}

// ———————————————————————————————————————————————————————————————————————
// Line simulation
// ———————————————————————————————————————————————————————————————————————

export interface AnchorPos {
  /** Line index (from the host's first line) holding the anchor's end. */
  line: number;
  /** x of the anchor's last fragment start / end on that line. */
  x0: number;
  x1: number;
}

interface SimResult {
  lineCount: number;
  anchors: AnchorPos[];
  /** Narrowest line width any card forced (Infinity if none). */
  minWidth: number;
}

/**
 * Lay out the whole host line by line. A line loses whatever the
 * exclusions take from either edge across its height: the same rule CSS
 * applies to line boxes beside floats.
 */
function simulate(
  blocks: TextBlock[], m: Metrics, cards: CardBox[], anchors: Anchor[],
): SimResult {
  const lh = m.lineHeight;
  const ex = cards.map(c => exclusionOf(c, m));
  let line = 0;
  const res: SimResult = {
    lineCount: 0,
    anchors: anchors.map(() => ({ line: -1, x0: 0, x1: 0 })),
    minWidth: Infinity,
  };

  for (let b = 0; b < blocks.length; b++) {
    const block = blocks[b];
    if (!block.prepared) {
      if (block.brTerminated) line++;
      continue;
    }
    const watching = anchors.flatMap((a, i) => (a.block === b ? [i] : []));
    let cursor: RichInlineCursor | undefined;
    let produced = 0;
    for (;;) {
      const { left, right } = intrusion(ex, line * lh, (line + 1) * lh);
      const avail = m.width - left - right;
      if (left || right) res.minWidth = Math.min(res.minWidth, avail);

      const range = layoutNextRichInlineLineRange(block.prepared, Math.max(1, avail), cursor);
      if (!range) break;

      if (watching.length) {
        let x = left;
        for (const f of range.fragments) {
          x += f.gapBefore;
          for (const i of watching) {
            if (anchors[i].items.has(f.itemIndex)) {
              res.anchors[i] = { line, x0: x, x1: x + f.occupiedWidth };
            }
          }
          x += f.occupiedWidth;
        }
      }
      cursor = range.end;
      produced++;
      line++;
    }
    if (produced === 0 && block.brTerminated) line++;
  }
  res.lineCount = line;
  return res;
}

// ———————————————————————————————————————————————————————————————————————
// Placing the open cards
// ———————————————————————————————————————————————————————————————————————

/** Where a card sits relative to its word: `k` lines down (0 = level with
 *  the word's line, 1 = the line below, …) and across. A card against an
 *  edge stays against it; any other card keeps its offset from the word's
 *  centre, so it follows the word when the text reflows. */
export interface Placement {
  k: number;
  align: "left" | "right" | "free";
  /** Card centre minus word centre, for "free" cards. */
  dx: number;
}

export interface FloatSpec {
  anchor: Anchor;
  cardW: number;
  cardH: number;
  /** Its placement last time, kept if it still fits; null to search. */
  pref: Placement | null;
}

export interface Placed extends Placement {
  box: CardBox;
  /** Whether it kept its preferred placement. */
  kept: boolean;
}

export interface Layout {
  placed: Placed[];
  /** Positions of the specs' anchors, then of any extra anchors asked for. */
  anchors: AnchorPos[];
  /** Bottom of the last line of text. */
  textBottom: number;
}

/** The narrowest a line of text may get beside cards: 30% of the column,
 *  but never under 96 px. */
const minTextWidth = (m: Metrics) => Math.max(96, m.width * 0.3);
/** How many lines below its word a card may be placed. */
const MAX_K = 16;

function topFor(line: number, k: number, m: Metrics) {
  return k === 0
    ? line * m.lineHeight + m.lineHeight * 0.15
    : (line + k) * m.lineHeight + m.gutter * 0.25;
}

const centreOf = (at: AnchorPos) => (at.x0 + at.x1) / 2;

function boxFor(spec: FloatSpec, at: AnchorPos, pl: Placement, m: Metrics): CardBox {
  const maxX = Math.max(0, m.width - spec.cardW);
  const free = centreOf(at) + pl.dx - spec.cardW / 2;
  const x = pl.align === "left" ? 0 : pl.align === "right" ? maxX : Math.min(maxX, Math.max(0, free));
  return { x, top: topFor(Math.max(0, at.line), pl.k, m), w: spec.cardW, h: spec.cardH };
}

/** Cards keep a gutter between them. */
function collides(b: CardBox, cards: CardBox[], g: number) {
  return cards.some(
    c => b.x < c.x + c.w + g && c.x < b.x + b.w + g && b.top < c.top + c.h + g && c.top < b.top + b.h + g,
  );
}

/**
 * Every placement worth trying for a card, nearest its word first: at each
 * line offset, under the word, against either edge, and against the sides
 * of the cards already placed.
 */
function byDistance(
  spec: FloatSpec, at: AnchorPos, m: Metrics, cards: CardBox[], belowOnly: boolean,
): Placement[] {
  const { cardW: w, cardH: h } = spec;
  const maxX = Math.max(0, m.width - w);
  const ax = centreOf(at);
  const ay = at.line * m.lineHeight + m.lineHeight / 2;
  const xs = new Set<number>([0, maxX, ax - w / 2, at.x0]);
  for (const c of cards) {
    xs.add(c.x + c.w + m.gutter);
    xs.add(c.x - m.gutter - w);
  }
  const seen = new Set<string>();
  const out: Array<Placement & { d: number }> = [];
  for (let k = belowOnly ? 1 : 0; k <= MAX_K; k++) {
    const cy = topFor(at.line, k, m) + h / 2;
    for (const raw of xs) {
      const x = Math.round(Math.min(maxX, Math.max(0, raw)));
      const key = `${k}:${x}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const align = x === 0 ? "left" : x === Math.round(maxX) ? "right" : "free";
      out.push({ k, align, dx: x + w / 2 - ax, d: Math.hypot(x + w / 2 - ax, cy - ay) });
    }
  }
  return out.sort((a, b) => a.d - b.d).map(({ k, align, dx }) => ({ k, align, dx }));
}

/**
 * Place every open card, in the text order of their words. Each card's
 * word is located with the cards before it in place; the card then keeps
 * its preferred placement if that still fits, or takes the nearest spot
 * that does. A spot fits when it overlaps no placed card, leaves enough
 * room for text, and moves no word placed so far (its own included). A
 * card only reflows text from its own top down, which is at or below its
 * word, so it never moves the words (or cards) before it.
 */
export function layoutAll(
  blocks: TextBlock[], m: Metrics, specs: FloatSpec[],
  opts: { extra?: Anchor[]; belowOnly?: number } = {},
): Layout {
  const cards: CardBox[] = [];
  const placed: Placed[] = [];
  const anchors: Anchor[] = [];

  specs.forEach((spec, i) => {
    anchors.push(spec.anchor);
    const before = simulate(blocks, m, cards, anchors);
    const at = { ...before.anchors[i], line: Math.max(0, before.anchors[i].line) };
    const line = at.line;

    const fits = (pl: Placement) => {
      const box = boxFor(spec, at, pl, m);
      if (collides(box, cards, m.gutter)) return null;
      const after = simulate(blocks, m, [...cards, box], anchors);
      if (after.minWidth < minTextWidth(m) && after.minWidth < before.minWidth) return null;
      const moved = after.anchors.some(
        (a, j) => a.line !== before.anchors[j].line || Math.abs(a.x0 - before.anchors[j].x0) > 0.5,
      );
      return moved ? null : box;
    };

    let chosen: Placed | null = null;
    if (spec.pref) {
      const box = fits(spec.pref);
      if (box) chosen = { ...spec.pref, box, kept: true };
    }
    if (!chosen) {
      for (const pl of byDistance(spec, at, m, cards, opts.belowOnly === i)) {
        const box = fits(pl);
        if (box) {
          chosen = { ...pl, box, kept: !spec.pref };
          break;
        }
      }
    }
    if (!chosen) {
      // Nowhere fits: below every placed card, under the word.
      const floor = Math.max(0, ...cards.map(c => c.top + c.h + m.gutter));
      let k = 1;
      while (topFor(line, k, m) < floor) k++;
      const pl: Placement = { k, align: "free", dx: 0 };
      chosen = { ...pl, box: boxFor(spec, at, pl, m), kept: false };
    }
    cards.push(chosen.box);
    placed.push(chosen);
  });

  const extra = opts.extra ?? [];
  const sim = simulate(blocks, m, cards, [...anchors, ...extra]);
  return { placed, anchors: sim.anchors, textBottom: sim.lineCount * m.lineHeight };
}

/**
 * The floats that make the text wrap around the cards: for each side, a
 * stack of bands from the top of the host, each as wide as the cards reach
 * in from that edge there (often 0). Only down to the end of the text:
 * below it there are no lines to push, and cards may sit side by side.
 * The last band reaches the lowest card's bottom, so the host (a
 * flow-root) grows to contain the cards.
 */
export function exclusionBands(cards: CardBox[], m: Metrics, textBottom: number) {
  const ex = cards.map(c => exclusionOf(c, m));
  const ys = new Set<number>([0, textBottom]);
  for (const e of ex) {
    if (e.top < textBottom) ys.add(Math.max(0, e.top));
    if (e.bottom < textBottom) ys.add(e.bottom);
  }
  const cuts = [...ys].sort((a, b) => a - b);
  const bands: Array<{ side: "left" | "right"; top: number; height: number; width: number }> = [];
  const last = { left: null as (typeof bands)[number] | null, right: null as (typeof bands)[number] | null };
  for (let i = 0; i + 1 < cuts.length; i++) {
    const [y0, y1] = [cuts[i], cuts[i + 1]];
    const reach = intrusion(ex, y0, y1);
    for (const side of ["left", "right"] as const) {
      const prev = last[side];
      if (prev && prev.width === reach[side]) prev.height += y1 - y0;
      else bands.push((last[side] = { side, top: y0, height: y1 - y0, width: reach[side] }));
    }
  }
  const floor = Math.max(textBottom, ...cards.map(c => c.top + c.h + m.gutter * 0.75));
  if (floor > textBottom) bands.push({ side: "left", top: textBottom, height: floor - textBottom, width: 0 });
  // CSS never puts a float above an earlier one, so sort by top.
  return bands.sort((a, b) => a.top - b.top);
}

export interface PlanInput {
  blocks: TextBlock[];
  metrics: Metrics;
  /** Cards already open in this host, in text order, with their placements. */
  open: FloatSpec[];
  /** Where the new card goes in that order. */
  index: number;
  anchor: Anchor;
  cardW: number;
  cardH: number;
  /** The anchor's last line index, from the live DOM. */
  domAnchorLine: number;
}

/**
 * Plan a newly opened card: the spot nearest its word that fits and lets
 * every card already open keep its own placement. If there's none, the
 * nearest spot that fits at all (some open cards then move to their own
 * nearest spots).
 */
export function planPlacement(p: PlanInput): Placement {
  const { blocks, metrics: m, open, index } = p;
  const base = layoutAll(blocks, m, open, { extra: [p.anchor] });
  const raw = base.anchors[base.anchors.length - 1];
  const at = { ...raw, line: Math.max(0, raw.line) };
  // If Pretext's line breaks disagree with the DOM's (fonts not yet
  // loaded, an unsupported style…), only place below the word, which can't
  // move it whatever the simulation got wrong.
  const belowOnly = raw.line !== p.domAnchorLine;
  const spec: FloatSpec = { anchor: p.anchor, cardW: p.cardW, cardH: p.cardH, pref: null };
  const fixed = open.map((s, i) => {
    const { k, align, dx } = base.placed[i];
    return { ...s, pref: { k, align, dx } };
  });
  const withNew = (pref: Placement | null) => [...fixed.slice(0, index), { ...spec, pref }, ...fixed.slice(index)];
  const openCards = base.placed.map(x => x.box);

  for (const pl of byDistance(spec, at, m, openCards, belowOnly)) {
    // Cheap test first: it can't overlap a card that keeps its place.
    if (collides(boxFor(spec, at, pl, m), openCards, m.gutter)) continue;
    const r = layoutAll(blocks, m, withNew(pl));
    if (r.placed.every(x => x.kept)) return pl;
  }
  const r = layoutAll(blocks, m, withNew(null), { belowOnly: belowOnly ? index : undefined });
  const { k, align, dx } = r.placed[index];
  return { k, align, dx };
}
