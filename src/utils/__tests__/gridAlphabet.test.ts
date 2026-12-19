import {
  GRID_GLYPHS,
  GRID_ROWS,
  hasGridGlyphs,
  layoutGridText,
} from "../gridAlphabet";

describe("gridAlphabet", () => {
  it("defines every letter A–Z", () => {
    const missing = [..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"].filter(
      ch => !(ch in GRID_GLYPHS)
    );
    expect(missing).toEqual([]);
  });

  it.each(Object.entries(GRID_GLYPHS))(
    "%s is a rectangular 5-row or 10-row (+ descender) glyph",
    (_ch, glyph) => {
      const res = glyph.length >= GRID_ROWS * 2 ? 2 : 1;
      expect(glyph.length).toBeGreaterThanOrEqual(GRID_ROWS * res);
      expect(glyph.length).toBeLessThanOrEqual(GRID_ROWS * res + res);
      const width = glyph[0].length;
      expect(width % res).toBe(0);
      glyph.forEach(row => {
        expect(row).toHaveLength(width);
        expect(row).toMatch(/^[#.]+$/);
      });
      // Every glyph touches its cap height and baseline.
      expect(glyph[0]).toContain("#");
      expect(glyph[GRID_ROWS * res - 1]).toContain("#");
    }
  );

  it("lays out text with one-cell letter gaps and three-cell word gaps", () => {
    // M A T T = 4×5 + 3 gaps; word gap 3; F R A N C H = 6×5, I = 1, + 6 gaps.
    expect(layoutGridText("Matt Franchi").width).toBe(20 + 3 + 3 + 30 + 1 + 6);
    expect(layoutGridText("cv").width).toBe(11);
  });

  it("scales half-cell glyphs to the same cap height", () => {
    const { path } = layoutGridText("B");
    expect(path.startsWith("M0 0h5v0.5h-5z")).toBe(true);
    expect(layoutGridText("B").width).toBe(5);
  });

  it("rejects characters it has no glyph for", () => {
    expect(hasGridGlyphs("Writing")).toBe(true);
    expect(hasGridGlyphs("Hi!")).toBe(false);
    expect(() => layoutGridText("Hi!")).toThrow(/no glyph for "!"/);
  });
});
