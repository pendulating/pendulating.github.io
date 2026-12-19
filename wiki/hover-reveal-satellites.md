# Hover reveals: images and notes that open inside the text

A hover reveal is a word or phrase in body text that opens a photo, logo, or
short note when you hover, click or tap it, and stays open until it's
clicked again. It's rendered by the
`HoverReveal` component. Nothing floats over the text. Instead, the reveal
opens *inside* the paragraph, and the surrounding text makes room for it.

- **Image / logo**: the card fades in at the free spot nearest the word
  (a line below it, beside it, or in the space under the text), and the
  rest of the paragraph wraps around it.
- **Text**: the note appears in the sentence as a parenthetical right after
  the word, e.g. "informational norms (expectations around how information
  should flow between parties) and …", and wraps with the paragraph. It
  appears and disappears whole (a short fade).

## Quick example

```astro
---
import HoverReveal from "@components/HoverReveal.astro";
---

<p>
  I work at
  <HoverReveal
    id="cornell-tech"
    variant="image"
    src="/assets/cornell-tech.webp"
    alt="Cornell Tech campus on Roosevelt Island"
    label="Cornell Tech campus"
    size="lg"
    shape="rect"
  >Cornell Tech</HoverReveal>, on Roosevelt Island. I study
  <HoverReveal
    id="informational-norms"
    variant="text"
    text="expectations around how information should flow between parties"
    label="Informational norms"
  >informational norms</HoverReveal>.
</p>
```

The phrase between the tags is the **anchor**. It gets a chunky band in the
card colour (sage in light mode), drawn as a background so it sits behind the
glyphs and overlaps their bottoms slightly. Hover/open switches the band to the
accent colour.

## Props reference

| prop | type | default | notes |
|---|---|---|---|
| `id` | string | — | Required for accessibility. Used for `aria-describedby`. |
| `variant` | `"image" \| "logo" \| "text"` | `"image"` | What opens |
| `src` | string | — | Image path (for `image` / `logo`). Put the file in `public/assets/`. |
| `alt` | string | `""` | Image alt text |
| `text` | string | — | For `variant="text"`. Write it as it should read *inside* the parentheses: lowercase, no final period. |
| `href` | string | — | Makes an image/logo card clickable. |
| `external` | boolean | `false` | Opens `href` in a new tab |
| `label` | string | — | Accessible label for the card |
| `size` | `"sm" \| "md" \| "lg"` | `"sm"` | Image/logo base size (88 / 116 / 148 px). Ignored for text. |
| `shape` | `"circle" \| "rect" \| "portrait"` | `"circle"` | `rect` = 1.5:1 landscape, `portrait` ≈ 1:1.5 book-cover. Ignored for text. |

There are no placement props. Where an image opens is worked out each time it
opens (see below). The old `placement`, `curve` and `distance` props, and the
tether line, are gone.

## How image placement works

`src/utils/hoverRevealLayout.ts` plans the placement with
[Pretext](https://github.com/chenglou/pretext) (`@chenglou/pretext`). Pretext
re-creates the paragraph's line breaks in plain JS from canvas-measured text
widths, so the browser never has to lay the page out again while the planner
thinks.

Reveals stay open, so a paragraph can hold several cards at once. Each
card is **pinned** at an exact spot in its paragraph. Where it cuts into
lines of text, the text wraps around it. Below the text there's nothing to
wrap, so cards can sit anywhere: directly under their word, or side by side.

A card's **placement** is a line offset from its word (0 = level with the
word's line, 1 = the line below, … up to 16) plus where across: against the
left edge, the right edge, or "free" at an offset from the word's centre (so
it follows the word if the text reflows). When a card opens, the planner
tries spots nearest the word first: under the word, against either edge,
and against the sides of open cards, at each line offset. It takes the first
spot that:

- overlaps no open card;
- moves no word: not the hovered one, and not any open card's word above it
  (so on lines of text a card ends up against an edge or other cards, since
  one placed mid-line would push the words beside it away);
- leaves every line at least 30% of the column wide (96 px minimum);
- lets every open card keep its own placement.

If nothing passes the last test, it takes the nearest spot that passes the
others, and the displaced cards find their own nearest spots. If no spot
passes at all, the card goes below every open card, under its word.

Whenever the text reflows (a card or note opens or closes, the column is
resized, fonts load), `layoutAll` re-places every card from where its word
now falls, keeping each placement where it still fits. So open cards travel
with their words, and nothing that's open gets covered.

Cards are capped at 45% of the column width, so they shrink on phones.

In the DOM, the cards are absolutely positioned in the paragraph (which is
`position: relative; display: flow-root`). The text wraps around them via
`exclusionBands`: at the start of the paragraph, a stack of floats down each
side, each band as wide as the cards reach in from that edge there (often
0), sorted by top and each cleared below the last on its side. The bands
stop at the end of the text; a last zero-width band reaches the lowest
card, so the paragraph grows to contain the cards.

If Pretext's line breaks ever disagree with the browser's (for example, if a
font hasn't loaded yet), the planner only places the new card below its word,
which can't move the word whatever the simulation got wrong.

## Behaviour

- **Mouse**: opens 60 ms after the pointer enters the word (so words the
  pointer merely crosses don't open). Moving away doesn't close it.
- **Click / tap**: toggles the word. Clicking an open card or note also
  closes it; a card with a link follows the link instead.
- **Keyboard**: the anchor is a focusable button (`tabindex="0"`,
  `role="button"`, `aria-expanded`); Enter or Space toggles it.
- Any number of reveals can be open at once.
- Opening: the text makes room at once and the card fades in. Closing: the
  card fades out, then the text closes up.
- `prefers-reduced-motion`: no scale, just a short fade.

## Adding a new image

1. Drop the image in `public/assets/` with a descriptive filename.
2. Optimize it: square images around 400×400, landscape around 800×534 (3:2).
3. Reference it as `src="/assets/your-file.webp"`.
4. Give each reveal a unique kebab-case `id`, and supply `alt` and `label`.

## Accessibility

- `aria-describedby` links the anchor to its card (or note), so screen
  readers announce the description without it being opened.
- The visible text note is `aria-hidden`, so it isn't read twice.

## Where the pieces live

- Component and its event script: `src/components/HoverReveal.astro`
- Placement planner (Pretext): `src/utils/hoverRevealLayout.ts`
- Styles: `src/styles/base.css`, under `/* ===== Hover Reveal (in-text images) ===== */`

## Gotchas

- **Write modifier class names out in full.** Tailwind only keeps `@layer`
  rules for class names it can find in source files, and it can't read
  template strings like `` `card--${variant}` ``. The component uses lookup
  maps (`VARIANT_CLASS`, `SHAPE_CLASS`) for this reason.
- **Keep the markup last in the component file.** Any whitespace after it
  renders as a space between the anchor word and the punctuation that follows
  it ("Cornell Tech ,").
- **Paragraphs with reveals become `display: flow-root`** (class
  `hover-reveal-host`, added on load) so they contain the floats.
- **Line-height must be uniform.** The planner assumes every line in the
  paragraph is one `line-height` tall. Inline images or mixed font sizes
  inside such a paragraph would throw the simulation off. It would then fall
  back to the safe below-the-word placement.
