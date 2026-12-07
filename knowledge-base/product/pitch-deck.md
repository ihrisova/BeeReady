# Pitch deck (Bulgarian)

Status: **built 2026-12-01**, awaiting user review.

## Request (user, 2026-12-01)

A short, professional product-pitch presentation in Bulgarian with "insanely good" motion graphics and a download-as-PowerPoint button. Order: project name with author (Ива Христова, 11 клас, ПМГ „Яне Сандански“, гр. Гоце Делчев) → idea → how it works → inspiration → technologies with logos. The user then said it must be **separate from the website**, so its libraries don't bloat the app.

## Where it lives

A standalone Vite + React 19 + TypeScript + Motion project in [`presentation/`](../../presentation/) with its own `package.json`. The website doesn't import it, and the root `tsconfig.json` and `eslint.config.mjs` exclude it. See the [presentation README](../../presentation/README.md) for commands.

- `npm run dev` (port 5180; launch config `beeready-pitch`) and `npm run build`. The build writes **one self-contained `dist/index.html`** with fonts and code inlined, so it opens offline, e.g. from a USB stick.
- All text is in [content.ts](../../presentation/src/content.ts). The web slides and the PowerPoint export both read it.

## Slides

1. Title: the BeeReady wordmark, a tagline, an author card and a honeycomb cluster with Pip.
2. Идеята: an animated dial. It first shows the problem (planned 30 min vs actual 55 min, "+25 мин"), then turns into a backwards schedule that ends at 19:30 "тръгване · навреме". A solution card follows.
3. Как работи: four cards. Voice with a typed quote and waveform; the schedule building right-to-left from the leave time; a live countdown ring; learning bars (plan vs reality vs new estimate).
4. Вдъхновение: the hive, the mirror (why it's voice-first) and the cherry blossom palette. **The inspiration copy is the agent's wording, not Iva's own story. Ask her to adjust it.**
5. Технологии: a honeycomb of logo tiles in four groups (Simple Icons; Motion and Web Speech use neutral glyphs because Simple Icons has no entry for them) and an architecture diagram with flowing packets.
6. Благодаря / Въпроси? with a confetti burst and expanding hex rings.

## Motion system

- A fixed 1920×1080 stage scaled to fit.
- Slide changes use a **honeycomb wipe**: ~216 hex cells sweep in the direction of travel.
- **Pip is one persistent mascot.** It flies between per-slide spots along a pollen trail and changes mood per slide. The mascot is a store-free copy of the app's `BeeMascot`.
- Word-mask text reveals, springs, and drifting backdrop washes that re-compose per slide.
- `prefers-reduced-motion` is respected: crossfade only, no wipe, no loops.
- Controls auto-hide after 2.8 s.
- Keys: ←/→, Space, PageUp/PageDown (presentation clickers), Home/End, F (fullscreen). Swipe also works.

## PowerPoint export

- Built in the browser with **pptxgenjs**. The slides are native and editable, using Georgia and Segoe UI because those are installed with Office and have Cyrillic.
- Images: Pip stills (rendered from the same component via `renderToStaticMarkup`), logos and backdrops, rasterised from SVG.
- `src/pptx/enhance.ts` post-processes the slide XML with JSZip. It adds a **Honeycomb** transition on slides 2 and 6 (fade fallback), a fade on 3–5, and automatic entrance animations (fade, float in, zoom) for every object named `a|effect|delay|dur`.
- Gotcha: pptxgenjs **mutates option objects in place**, so a shared `shadow` object broke the file after its first use ("PowerPoint couldn't read"). Option objects are now created fresh with `shadow()` and `noLine()`.

## Verification (2026-12-01)

- Both the Node build (`npm run pptx:test`, using resvg) and the actual browser download (dev `?save` hook → `out/BeeReady-browser.pptx`) were opened in **real PowerPoint via COM** (`out/check.ps1`). Results: 6 slides; 23–92 entrance animations per slide; transitions recognised (Honeycomb on 2 and 6). The slides were exported to PNG and reviewed, and the overlaps found were fixed.
- Web deck: the agent reviewed every slide in the browser pane at 1600×900 and saw the wipe and Pip's flight mid-transition. Overlaps on slides 1–4 were fixed.
- `tsc --noEmit` is clean and `npm run build` succeeds.
- Haiku QA: see [state](../state.md).
