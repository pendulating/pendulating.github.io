# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

Matt Franchi's personal + academic website (https://mfranchi.net), built on the AstroPaper
theme. Astro 4 + React islands + Tailwind, statically built and deployed to GitHub Pages.

## Commands

The package manager is **pnpm** (CI and `withastro/action` use it; there is a `pnpm-lock.yaml`).

- `pnpm dev` — local dev server (default port 4321)
- `pnpm build` — production build to `dist/` (runs `astro check` then `astro build`)
- `pnpm preview` — serve the built `dist/`
- `pnpm lint` — ESLint over the repo
- `pnpm format` / `pnpm format:check` — Prettier (with astro + tailwind plugins)
- `pnpm test` — Jest (ts-jest, ESM). `pnpm test:watch`, `pnpm test:coverage`
- `pnpm test:schema` — runs only `src/utils/__tests__/schemaValidation.test.ts`
- Run a single test: `pnpm jest path/to/file.test.ts` or `pnpm jest -t "test name"`

Jest mocks `astro:content` via `src/utils/__mocks__/astroContent.js`, so content-collection
schemas can be unit-tested without the Astro runtime.

Deployment is automatic: any push to `main` triggers `.github/workflows/deploy.yml`.

## Architecture

### The "flair" multi-persona system

The site presents three parallel personas sharing one codebase:

- **academic** — root path `/`
- **me** — path `/me` (personal/music side)
- **longitudeLane** — path `/longitude-lane` (the design studio)

`src/flair/config.ts` (`FLAIRS`) maps each flair to its own set of content collections:
`blog`/`meBlog`/`llBlog`, `projects`/`meProjects`/`llProjects`, plus the media collections
(`albums`/`meAlbums`, `snips`/`meSnips`, `playlists`/`mePlaylists`). The media collections
are **optional** on `FlairConfig` — `longitudeLane` omits them. Only `blogCollection` and
`projectsCollection` are actually read by pages today.

Pages under `src/pages/me/**` and `src/pages/longitude-lane/**` mirror the root pages but
select their own flair. Use `toFlairPath(basePath, route)` to build flair-correct links and
pass `basePath` (typed `FlairBasePath`) to shared components like `Header`. `Header` derives
its wordmark from `FLAIR_BY_BASE_PATH[basePath].logoText`, so flair-aware layouts
(`Posts`, `TagPosts`, `PostDetails`) get the right branding without threading a prop.

**Adding a flair:** extend `FlairId`/`FlairBasePath`/the collection-name unions in
`src/flair/config.ts`, add the entry to `FLAIRS` *and* `FLAIR_BY_BASE_PATH` (the latter is a
total `Record`, so TypeScript will flag a missing entry), register the collections in
`src/content/config.ts`, then copy `src/pages/longitude-lane/**` as the page template.
Shared components type `basePath` as `FlairBasePath` and derive their prefix via
`basePath === "/" ? "" : basePath` — never hardcode a comparison against one flair.

`src/utils/flairPostSplit.ts` is the exception to the strict collection split: posts in the
`blog` collection tagged music/sheet-music (or in `PERSONAL_POST_SLUGS`) are filtered *out*
of the academic home and merged *into* `/me`. When changing what appears on either home
page, check `isAcademicPost` / `isMusicRelatedPost` / `mergePostsBySlug`.

### Content collections

All collections and Zod schemas live in `src/content/config.ts` (Astro
`experimental.contentLayer` is on). Notable: the `projects`/`meProjects` schema carries
optional geospatial fields (`coordinates`, `geojson`, `geojsonUrl`, `boundingPolygon`) that
drive the interactive project map. Photo/album collections use Astro's `image()` for typed
local image assets. Edit schemas here and adjust `schemaValidation.test.ts` together.

`llProjects` mirrors the `projects` shape except `category`, which is a free-form string
defaulting to `"studio"` — the academic taxonomy (`dense-street-imagery`, etc.) does not
apply to studio work. `ProjectCard`/`ProjectCardGrid` accept the `ProjectEntry` union from
`src/types/content.ts` (alongside `PostEntry`), so they render any flair's projects.

### Issue-driven content automation

`.github/workflows/issues-to-content.yml` converts GitHub issues into content. Adding a
`snip`, `playlist`, or `album` label parses the issue body (section headers like `### Content`,
`### Tags (optional)`), downloads any attached images for albums, writes Markdown into
`src/content/<type>/`, commits to `main`, and dispatches the deploy workflow. Keep that
parser in sync with the issue-template field names and the collection schemas.

### Admin interface

`/admin` (`src/pages/admin/index.astro` + `src/components/admin/*`) is a client-side React
app for authoring content. It authenticates with an encrypted GitHub token
(`cryptoUtil.ts`, `public/data/encryptedSettings.json`) and writes content via the GitHub
API (`githubService.ts` / `githubDirectService.ts`). It is fully client-side — there is no
backend server.

### Interactive maps

Project pages render maps with deck.gl + maplibre-gl (`ProjectMapView.tsx`,
`DeckGLArcMap.tsx`, plus React-wrapper components). Large geo datasets are loaded as
Parquet/GeoArrow via `@loaders.gl` and `@geoarrow/deck.gl-layers`;
`src/utils/convertRobotabilityGeoarrow.ts`, `geojsonCentroid.ts`, and `geojsonCrop.ts`
support this. The `claustrophobic-streets` post is the main consumer.

### Other notable pieces

- **brain** (`/brain`, `BrainPage.tsx`, `Whiteboard.tsx`, `src/styles/whiteboard.css`) — a
  whiteboard/canvas view of albums, snips, and playlists.
- **OG images** — generated at build via satori + `@resvg/resvg-js`
  (`src/utils/generateOgImages.tsx`, `og-templates/`, routes under `src/pages/og/`).
  `@resvg/resvg-js` is excluded from Vite `optimizeDeps`.
- **Social sharing** — see `SOCIAL_SHARING.md`; `ShareLinks.astro`,
  `InstagramStoryShare.astro`, `socialSharing.ts`.
- **HoverReveal** — words in body text that open an image (as a float the paragraph wraps
  around, placed with Pretext in `src/utils/hoverRevealLayout.ts`) or an inline
  parenthetical note; see `wiki/hover-reveal-satellites.md` before touching `HoverReveal.astro`.

## Conventions

- Import via path aliases, not relative paths: `@config`, `@components/*`, `@layouts/*`,
  `@utils/*`, `@content/*`, `@flair/*`, `@assets/*`, `@styles/*` (see `tsconfig.json`).
- TypeScript is `astro/tsconfigs/strict`.
- `src/config.ts` holds site-wide settings (`SITE`, `SOCIALS`, `PROFILE`, `LOCALE`).
- `old/` is dead/legacy code (not built). `dist/` is build output. `wiki/` is internal docs.
- When adding a content type or page, create both the academic and `/me` variant unless it
  is intentionally single-persona.
