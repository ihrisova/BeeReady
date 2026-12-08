# Themes and mascots (v3, refreshed v4)

> **v4 (2026-12-07):** the user supplied a pink mock-up (Today + Calendar, saved as `knowledge-base/references/blossom-v4-mockup-ref-v1.webp`) and said "this is how the app should look for girls, and something just as cool when it's neutral and for men". Each theme now has its own ornament language ([Ornaments.tsx](../../src/components/theme/Ornaments.tsx)), calendar tints (`--tint-1…6` + `-ink`), a timeline marker and a card treatment:
>
> | Theme | Audience (onboarding default) | Colours | Ornaments | Marker | Cards |
> | --- | --- | --- | --- | --- | --- |
> | Blossom | Women, and the app default | Blush `#fcf0f4`, rose `#d77fa1`, button `#b8527e`, wine ink `#3f1d30` | Cherry branch, ribbon bows, heart flourish | Heart | Stitched dashed "lace" edge (`--stitch`) |
> | Honeycomb | Non-binary / prefer not to say | Cream, honey, cocoa (unchanged) | Honeycomb cluster, daisies, little bee flight path | Hexagon | Honey-tinted border |
> | Grove | Men | Stone `#f1f3f0`, forest `#2f6652`/`#4f8a72`, charcoal button with a lip, amber sun | Mountains, pines, sun, contour lines, compass | Diamond | Clean, coloured left rule on calendar blocks |
>
> Ornaments render all three variants; `.for-<theme>` CSS rules show the right one before hydration. Card classes: `.card-soft` and `.tint-card` (set `--r`, and `--t`/`--t-ink` via `tintVars()`), in `@layer components` so `[--r:…]` utilities win. The Blossom tables below describe the v3 values; v4 values live in [globals.css](../../src/app/globals.css). **Awaiting user approval.**

Status: **implemented 2026-11-25**, not yet approved by the user.

## Why

The user said the Honeycomb look read "too much like a learning app rather than a productivity app for women". They supplied two references and asked for them to be "the main palette". In a follow-up they asked for **custom themes and custom mascots**, with this palette as the **first theme**.

References (saved, see [image index](../references/index.md)):

- `blossom-palette-ref-v1.webp`: a Palettepoint card over cherry blossom. Back in Black `#16131F`, Mountain Heather `#F0D9E4`, Decanting `#C1A0AC`, Funkie Friday `#4A3F4B`, Moonscape `#806C79`. Headings set in a heavy high-contrast serif.
- `blossom-bee-photo-ref-v1.webp`: a bumblebee (black, amber band, cream tail) on pale cherry blossom against terracotta.

## How it works

- `<html data-palette="…">` selects the theme. `data-theme="light|dark"` selects the mode. Every theme has both modes.
- Theme colours, fonts, the button look and the logo live as CSS variables in [globals.css](../../src/app/globals.css). Each theme has a `[data-palette="id"]` block and a dark block. Token names are **roles**, not colours: `--honey` means "the accent". In Blossom it is mauve.
- Any element can carry `data-palette` to preview another theme inside the page. The Profile theme cards use this, so each card renders in its own colours and type. `.display` reads `--font-heading` directly so the nested font works.
- Theme metadata (name, blurb, swatches, suggested mascot) is in [themes.ts](../../src/lib/themes.ts).
- Settings: `settings.palette` (`ThemeId`) and `settings.mascot` (`MascotId | "auto"`) in [types.ts](../../src/lib/types.ts). Both default to Blossom / auto. The preflight script in [layout.tsx](../../src/app/layout.tsx) sets `data-palette` before first paint. [AdaptiveBackground](../../src/components/shell/AdaptiveBackground.tsx) keeps it in sync after hydration.
- Backdrop motifs: each theme's decoration is marked `data-motif="…"` and shown by CSS for the matching palette. That avoids a flash before hydration.
- Pickers: [LookPickers.tsx](../../src/components/settings/LookPickers.tsx), shown in Profile → "Look & feel". Light/dark is the "Mode" row.

### Adding a theme

1. Add an entry to `THEMES` in `themes.ts`. Add its id to `ThemeId`.
2. Add `[data-palette="id"]` and `[data-palette="id"][data-theme="dark"], [data-theme="dark"] [data-palette="id"]` blocks in globals.css. Define every token that the Honeycomb block defines. Add atmosphere overrides if wanted.
3. Optionally add a `data-motif` decoration in AdaptiveBackground plus its CSS show rule.
4. If the theme uses new fonts, load them in layout.tsx (with `preload: false` unless it becomes the default).

## Theme 1 · Blossom (default)

| Role | Light | Dark |
| --- | --- | --- |
| Paper / paper-2 / paper-3 | `#fbf6f8` / `#f6e9ef` / `#f0d9e4` (Mountain Heather) | `#16131f` (Back in Black) / `#1f1a28` / `#2b2433` |
| Ink / ink-2 / ink-3 | `#16131f` / `#4a3f4b` (Funkie Friday) / `#766370` (Moonscape, darkened for contrast) | `#f6ecf1` / `#dac8d1` / `#ab97a3` |
| Accent `--honey` / deep / soft | `#c1a0ac` (Decanting) / `#806c79` / `#f0d9e4` | same accent; soft `#4a3f4b` |
| Accent text `--amber-ink` | `#7a4b60` | `#f0d9e4` |
| Primary button | Soft black pill with a heather label and a soft shadow (no lip) | Heather pill with a black label |
| Lateness (clay) | `#e7b0a0` from the photo's terracotta | |
| `--pollen` | `#d9a043`, the bumblebee's amber. Used sparingly: blossom stamens and Pip | |

- Type (2026-12-08, Cyrillic): **Comfortaa 700** for display and **Manrope** for UI (was Playfair Display + DM Sans, which lack Cyrillic). Honeycomb: Rubik + Nunito. Grove: Geologica + Manrope. `font-size-adjust: 0.47` keeps sizes consistent across themes.
- Backdrop: a soft heather/terracotta wash, a faint mauve honeycomb in the corners and cherry-blossom sprigs top-right and bottom-left.
- Note: the user rejected a "Claude-like serif" (thin Instrument Serif) in v1. Playfair at heavy weight is different: high contrast and fashion-editorial, and it matches the reference card. **Ask the user to confirm the heading font.**

## Theme 2 · Honeycomb

The previous v2 look, kept as an option. Cream, honey yellow, cocoa ink, yellow sticker button with a 3px lip, Bricolage Grotesque + Figtree, honeycomb backdrop with filled cells. See [direction](direction.md).

## Theme 3 · Grove (2026-11-26, not yet approved)

Sage, slate and charcoal with a warm amber pollen note. Bricolage Grotesque 700 headings + DM Sans body, charcoal pill button, the honeycomb backdrop motif tinted sage. Suggested mascot: Honey. Selected when someone picks **Man** in onboarding's "About you" step (`suggestedTheme()` in [onboarding.ts](../../src/lib/onboarding.ts)); picking Woman selects Blossom. Anyone can change it in Profile.

| Role | Light | Dark |
| --- | --- | --- |
| Paper | `#f4f6f1` / `#eaeee6` / `#dde4d8` | `#151a17` / `#1c231f` / `#26302a` |
| Ink | `#1b211e` / `#3c4842` / `#5f6b64` | `#eef2ea` / `#cdd6cb` / `#9eaa9f` |
| Accent / deep / soft | `#9fb59a` / `#5e7a5a` / `#e3e9df` | same accent; deep `#c5d6c0` |
| Button | Charcoal `#1f2723`, light label | Pale sage `#dfe8da`, dark label |

## Mascots (Pip skins)

**v5 redraw (2026-12-07):** the user asked for the mascot to be "completely remade" to look like their logo reference ([beeready-logo-cloud-bee-ref-v1.webp](../references/beeready-logo-cloud-bee-ref-v1.webp)). Pip is now flat, sticker-like line art: a round body, a thick wine outline, flat fills (no gradients, blur, fuzz or shine), a honey top, one wine band and a cream belly. Pink wings have two lobes and a soft line between them. The antennae are thin stalks with ball tips. Pip has a pink five-petal flower on her head, oval eyes with two white shines and flat pink cheeks. The drawing lives in [pipArt.tsx](../../src/components/mascot/pipArt.tsx), and the logo uses it too. [BeeMascot.tsx](../../src/components/mascot/BeeMascot.tsx) only adds motion and moods (unchanged motion model). The art uses no SVG ids, so duplicate copies on a page can't clash.

Pip's shape, face, motion model and moods are shared. A skin (`MascotSkin` in themes.ts) sets only flat colours (`ink`, `body`, `belly`, `band`, `wing`, `wingLine`, `cheek`, `petal`…) and an accessory (`flower`, `crown`, `bow`, `none`).

| Skin | Look | Default for |
| --- | --- | --- |
| **Bumble** | The logo bee: honey yellow, a wine band and outline, a cream belly, pink wings and a pink flower | Blossom |
| **Petal** | A blush-pink body, a plum band and outline, and a crown of three white flowers | — |
| **Honey** | Honey yellow with cocoa lines and no accessory | Honeycomb, Grove |
| **Kitty** (not yet approved) | A cream kitten with a wine outline, mauve tabby marks, pink ears, nose and bow, whiskers, front paws and a curled tail | — |

Kitty uses a second body plan: `species: "cat"` swaps the wings, antennae and band for ears (they move like the antennae), a tail (`tailMotion`), tabby marks (the `band` colour), a white chest, whiskers, a nose and paws. It has a "w" mouth for idle, listening and sleeping. The eyes, cheeks, brows, poses and effects are shared.

"Match theme" (`mascot: "auto"`) follows the theme's suggested skin. `<BeeMascot variant="…">` forces a skin (used by the pickers).

## Logo (v5, 2026-12-07)

The user's reference image is now the logo. It is built in code in [Wordmark.tsx](../../src/components/brand/Wordmark.tsx):

- `LogoLockup` is the full logo: "BeeReady" in Dancing Script 700 (`--font-script`, loaded in layout.tsx) on a pink outlined cloud, with Pip below. It is used on the splash/redirect screen (`/`).
- `Logomark` shows Pip on her own.
- `Wordmark` combines the Logomark and the script name, in every header. Only its text follows the theme (`text-ink`).
- The favicon is [icon.svg](../../src/app/icon.svg), a hand-copied static version of `PipStatic`. Keep it in sync if the art changes. The stock `favicon.ico` was removed.
- The logo always uses the Bumble colours, in every theme. The `--logo-*` CSS tokens are no longer used.
- The auth screen's cell behind Pip is now the logo's cloud (`CLOUD_PATH`).

### Adding a mascot

Add an entry to `MASCOTS` and its id to `MascotId`. New accessory kinds need a branch in `Accessory` (pipArt.tsx). A new animal needs a `species` value and its own parts in pipArt.tsx and BeeMascot (see the cat). Keep the ink dark enough that the eyes read on the body colour.
