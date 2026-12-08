# Pitch deck (Bulgarian)

Status: **rebuilt simple, 2026-12-07**. Awaiting user review.

## History

- 2026-12-01: an animated deck (React, Motion, Three.js scenes, honeycomb wipe, flying Pip) with a pptxgenjs PowerPoint export.
- 2026-12-07: the user asked for "a very simple presentation… but still with good design" and for all earlier presentations to be removed. The old `presentation/` project, including its PowerPoint export and `out/` test files, was deleted. It was git-ignored and never committed, so it can't be recovered. The new deck replaces it.

## Where it lives

[`presentation/`](../../presentation/) is a standalone Vite + vanilla TypeScript project. Its only dependencies are fonts plus vite, vite-plugin-singlefile and typescript, and the website doesn't import it. The repository's `.gitignore` ignores `/presentation/`. See the [presentation README](../../presentation/README.md).

- `npm run dev` (port 5180; launch config `beeready-pitch`) and `npm run build`, which writes one self-contained offline `dist/index.html`.
- Slide text and layout: `presentation/index.html`. Styles: `src/styles.css`. Navigation: `src/main.ts`. Pip and logo art: `src/pip.ts`, copied from the app's `icon.svg` and `LogoLockup`.

## Slides (fixed 1600×900 stage, scaled to fit)

1. Title: "Готова навреме. Спокойно.", a one-line pitch, the author card (Ива Христова, 11 клас, ПМГ „Яне Сандански“, гр. Гоце Делчев) and the BeeReady logo lockup.
2. Идеята: the "Още пет минути…" problem and a solution card with three pillars.
3. Как работи: four numbered step cards.
4. Технологии: four groups of chips (Frontend, Backend, AI and voice, Ideas) and a footnote saying no UI libraries are used.
5. Благодаря / Въпроси? with Pip.

Design: Blossom palette, Playfair Display headings, Manrope body, Dancing Script for the wordmark, a faint honeycomb in the corner, and a rose progress bar. Motion is a crossfade plus a staggered rise, with a gentle hover on Pip on the last slide. All of it is turned off under `prefers-reduced-motion`. Keys: ←/→, Space, PageUp/PageDown, Home/End, F (fullscreen), click, swipe. The controls auto-hide.

## PowerPoint (2026-12-08)

The user asked for the deck as PowerPoint. `npm run pptx` ([scripts/build-pptx.mjs](../../presentation/scripts/build-pptx.mjs), pptxgenjs + resvg as devDependencies) writes `presentation/BeeReady.pptx`, which is git-ignored with the rest of the folder.

- The 5 slides are native and editable, with sections, two layouts with a title placeholder for the section label, and speaker notes in Bulgarian. Fonts are Georgia (headings) and Calibri (body), because Playfair and Manrope aren't installed with Office.
- The background, Pip, the logo lockup, the header brand and the icons are PNGs rendered from the same SVG. The script wordmark uses Dancing Script, unwrapped from the fontsource WOFF to TTF for resvg.
- Colours are literal hex on the shapes. If `PPTX_SKILL` points at the pptx skill folder (run with `NODE_PATH=presentation/node_modules`), the Blossom palette is also written into the theme.
- Checked: the pptx skill's `validate.py` passes. All 5 slides were exported to PNG through real PowerPoint (COM) and reviewed. The section labels (centred) and the tech chips (wrapping into the footnote) were fixed and re-checked.

## Verification (2026-12-07)

- `tsc --noEmit` and `npm run build` succeed.
- The agent viewed all 5 slides at 1600×900 in the browser pane and fixed the slide 2 heading wrap and the empty gap on the tech slide. Note: the background pane throttles CSS transitions, so a screenshot taken right after loading can look blank. The DOM confirmed the slides reach opacity 1.
- Haiku QA not run.
