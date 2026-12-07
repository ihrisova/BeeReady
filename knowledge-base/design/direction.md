# Design direction — "Honeycomb"

> **v3 update (2026-11-25):** the app is now themeable. **Blossom** is the default theme; Honeycomb (below) is the second theme. The palette and typography sections here describe the Honeycomb theme only. Layout, surfaces, Pip's motion model and the live routine still apply to every theme. See [themes and mascots](themes.md).

Status: **v2, implemented 2026-11-25** after user feedback on v1 ("Golden hour glass"). The user found v1 "too strange": the dark background, the 3D glassmorphism and the Claude-like serif. They asked for honeycomb patterns. v2 has not yet been approved by the user.

## What changed from v1 (and why)

| v1 "Golden hour glass" | v2 "Honeycomb" | User feedback |
| --- | --- | --- |
| Auto dark mode (OS or 21:00–05:00) | **Light by default.** Dark only if chosen in You → Appearance. "auto" is treated as light | Didn't like the dark background |
| Frosted glass (`glass-1/2/3`, backdrop blur, gradient hairlines, film grain) | **Flat "sticker" surfaces** (`surface-1/2/3`): solid white card, 1px cocoa outline, flat offset shadow. No blur, no grain | Didn't like the 3D glassmorphic look |
| Instrument Serif headings + Geist | **Bricolage Grotesque** (display) + **Figtree** (UI) | "Font is way too Claude-like" |
| Drifting colour glows | Cream wash + **honeycomb pattern** in the corners + a few filled honey cells | Asked for honeycomb patterns |

## Concept

Bright, friendly and sunny: a cream page, honey-yellow accents, warm cocoa ink and honeycomb in the margins. Controls look like chunky, pressable stickers rather than glass. It should feel like a cheerful consumer app, not a dashboard.

Signature elements:

1. **Pip.** The mascot is the assistant's face and its main control. Tap or hold Pip to talk.
2. **The Honey Dial.** The live routine as a ring spanning *this* routine ([CircularSchedule.tsx](../../src/components/schedule/CircularSchedule.tsx)).
3. **Honeycomb backdrop.** A tinted hex-grid mask, strongest top-right and bottom-left, with a few filled cells ([AdaptiveBackground.tsx](../../src/components/shell/AdaptiveBackground.tsx)). `data-atmosphere` only nudges the tint (late = warmer, celebrate = more golden).
4. **Honey button** (`.btn-honey`): solid honey, 1.5px cocoa outline and a 3px "lip" shadow that presses down on click. Reserved for the primary action.

## Palette (tokens in [globals.css](../../src/app/globals.css))

| Token | Light | Use |
| --- | --- | --- |
| `--paper` / `--paper-2` / `--paper-3` | #fffaf0 / #fff3d9 / #fde8b8 | Canvas, soft fills |
| `--card` | #ffffff | Surfaces |
| `--ink` … `--ink-4` | #2b2118 / #57473a / #7e6c5b / #ad9b86 | Text hierarchy (warm cocoa) |
| `--outline` | #2b2118 | Sticker outlines and button lips |
| `--honey` / `--honey-2` / `--honey-soft` / `--honey-deep` | #ffc21a / #ffd65c / #ffeaa8 / #e39a00 | Brand accent, charts, highlights |
| `--amber-ink` | #8a5600 | Honey-coloured *text* (passes contrast) |
| `--sage`, `--clay`, `--mist`, `--rose` (+ `-ink`) | | Status and activity colours. Lateness is clay, never red |
| `--comb` | rgb(227 154 0 / 0.16) | Honeycomb line tint |

Dark tokens still exist (`[data-theme="dark"]`) for people who opt in.

## Typography

- **Bricolage Grotesque** (`.display`, weight 700, tracking −0.03em, optical size 48) for headlines, Pip's spoken lines and big labels. `font-size-adjust: 0.47` keeps the v1 pixel sizes fitting.
- Emphasis inside a headline (`<span class="italic">` or `<em>`) renders as a **honey highlighter stroke** in amber ink, not italics.
- **Figtree** for UI text. **Tabular numerals** (`.tabular`) for every time and statistic.
- `.eyebrow`: small uppercase labels.

## Materials and shape

- `surface-1` (quiet: inline controls, admin cards), `surface-2` (cards, dock, desktop assistant, auth card), `surface-3` (sheets, dialogs, drawers).
- Pills and circles for actions. `.hex` clip-path for avatars and badges (admin users, bug dialog icon). `.arch` is kept for imagery.
- Overlays use a flat cocoa scrim (no blur).

## Pip (mascot)

Animated SVG with Motion ([BeeMascot.tsx](../../src/components/mascot/BeeMascot.tsx)).

**Motion model (v2 fix):** v1 animated each mood as its own keyframe loop. Every mood change restarted the loop from frame 0, so Pip snapped. The "success" hop also jumped 30px in 1.2s. The user reported this as "the bee doesn't fly smoothly but goes and comes back too fast". Now there is **one continuous hover** (a phase integrated on every animation frame). Each mood is only a target pose in `POSES`: bob height, period, resting offset, tilt, sway and scale. Soft springs (`SOFT`) ease between targets, so mood changes glide. The ground shadow follows the body's height. Error keeps a short one-off shake. Under reduced motion the bob and sway are zero and only the static pose remains.

| State | Pose |
| --- | --- |
| idle | 7px bob over 3.6s, gentle sway |
| listening | Lifted slightly, small quick bob, scale 1.03, halo follows mic |
| processing | Pollen orbit, eyes up, slight tilt |
| speaking | Mouth follows amplitude, small bob |
| success | Floats higher with a bigger, slower bob (no hop), pollen burst |
| concern / error / sleeping | Low, still, tilted |

## Layout

- **Mobile:** floating dock with Pip in the centre; the assistant opens as a bottom sheet.
- **Desktop:** left nav (with Admin and Report a bug at the bottom), a central canvas, and Pip's stage on the right.
- **Auth** (`/login`, `/signup`): Pip on a large honey cell on the left, the form card on the right. On mobile they stack.
- **Admin** (`/admin/*`): its own shell, a left nav (horizontal on mobile), flat cards, honey single-series charts.

## Live routine (v2.1, after user feedback "I don't like how this looks")

- **Dial face:** a flat white card with a crisp outline. A leftover glass gradient that pointed at deleted tokens used to render as a dark blob.
- **Countdown:** bold Bricolage digits. When you're late, the dial says "Time to leave · 2h 5m past your leave time" instead of a huge `+23:06:54`.
- **Header:** one status pill (On track / Tight / Running late), replacing the two duplicated gauges.
- **Cards:** the right column is cards. Now (step and controls), predicted ideas (only for visual steps), and Up next, ending in "Leave the house · time".
- **Pip:** on desktop Pip sits under the dial, no longer a fixed pod covering content.
- **Stale routines:** a routine more than 3h past its leave time shows a sleeping-Pip "This routine is from earlier" card (Save to history / Discard). It doesn't nag.
- **Background:** the "late" atmosphere is now only a slight warm tint; the strong orange glow is gone.

## Pinterest

Ideas appear by themselves (predicted searches for the step, occasion, time and style). Pins render in BeeReady's own grid; tiles open Pinterest when in-app search isn't available. See [architecture](../architecture/overview.md#pinterest).

## Microcopy

Warm, short and calm. No forced bee puns. Coaching tone (gentle / direct / cheerful) changes Pip's phrasing.
