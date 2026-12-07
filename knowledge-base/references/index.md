# Image References

This folder lives inside the project knowledge base at `knowledge-base/references/`. All image paths below are relative to this folder.

## Uploaded references

| File | Provenance | Intended use | Feedback | Status |
| --- | --- | --- | --- | --- |
| [blossom-palette-ref-v1.webp](blossom-palette-ref-v1.webp) | Uploaded by the user, 2026-11-25. A Palettepoint palette card over cherry blossom (third-party image, reference only, not for shipping) | Source of Theme 1 "Blossom" colours: Back in Black #16131F, Mountain Heather #F0D9E4, Decanting #C1A0AC, Funkie Friday #4A3F4B, Moonscape #806C79. Also the heavy-serif heading style | User: "change that app so this is the main pallete" | Reference |
| [blossom-bee-photo-ref-v1.webp](blossom-bee-photo-ref-v1.webp) | Uploaded by the user, 2026-11-25. Photo of a bumblebee on cherry blossom (third-party image, reference only, not for shipping) | Mood for Blossom; the source of the "Bumble" Pip skin (amber, black stripe, cream tail, blossom) and the terracotta lateness colour | Same message | Reference |
| [beeready-logo-cloud-bee-ref-v1.webp](beeready-logo-cloud-bee-ref-v1.webp) | Uploaded by the user, 2026-12-07 | **The BeeReady logo** and the style for every Pip skin (flat, thick wine outline, honey/wine/cream bee, pink wings, flower, script name on a cloud). Rebuilt in code; the image itself isn't shipped | User: "completely remake the mascot models, i want it to look like this and be in this aesthetic. also change this to be the logo" | Approved by the user as the logo |
| [blossom-v4-mockup-ref-v1.webp](blossom-v4-mockup-ref-v1.webp) | Uploaded by the user, 2026-12-07. Two phone mock-ups (Today and Calendar day view) in blush pink with cherry blossom, bows, heart timeline markers, scalloped cards and a 5-tab bar | Target look for the v4 Blossom theme (women) and the layout of Today and Calendar for every theme | User: "this is how the app should look like for girls. and something just as cool when its neutral and for men too" | Reference |

## Generated logo concepts

[Scallop Sketch, Ready Bell, and Wingbeat](beeready-pip-logo-concepts.md) records three very cute Pip marks, including a front-facing interpretation of the original sketch, with prompts and review notes. User selection is pending.


[BeeReady sketch and Pip logo concepts](beeready-sketch-logo-concepts.md) records Sketch Emblem, Minute Dial, and Takeoff, with generation prompts and visual review. The [original user sketch](beeready-logo-sketch-ref-v1.png), uploaded 2026-12-07, is preserved as the composition reference for Sketch Emblem. User selection is pending.

[Cartoon BeeReady logo concepts](beeready-cartoon-logo-concepts.md) records the current Pip Peek and Pip Perch boards, prompts, and visual review. The [Bumble Pip app render](pip-bumble-app-reference-v1.png) was rendered from [BeeMascot.tsx](../../src/components/mascot/BeeMascot.tsx) with motion disabled to serve as the character reference. Logo approval is pending.

[BeeReady logo concepts](beeready-logo-concepts.md) records the earlier abstract ImageGen exploration. The user subsequently asked for the actual Pip in a cartoon wordmark and icon.

## Code-drawn visuals

| Visual | Source | Origin | Agent review | User approval |
| --- | --- | --- | --- | --- |
| Pip mascot v5 (8 states × 4 skins: Bumble, Petal, Honey, Kitty) | [pipArt.tsx](../../src/components/mascot/pipArt.tsx) (drawing), [BeeMascot.tsx](../../src/components/mascot/BeeMascot.tsx) (motion), skins in [themes.ts](../../src/lib/themes.ts) | Redrawn in code 2026-12-07 from beeready-logo-cloud-bee-ref-v1.webp (replaces the 2026-11-25 gradient bee) | All skins and moods checked enlarged in the browser. Fixed the wing lines poking past the outline; the eyes and flower were enlarged to match the reference | Pending |
| Logo v5: LogoLockup, Logomark, Wordmark, favicon | [Wordmark.tsx](../../src/components/brand/Wordmark.tsx), [icon.svg](../../src/app/icon.svg) | Rebuilt in code 2026-12-07 from beeready-logo-cloud-bee-ref-v1.webp (replaces the hexagon logomark) | Lockup checked at 420px against the reference: the script text was made larger and bolder to match | Pending (code rebuild of a user-approved design) |
| Blossom backdrop sprigs | [AdaptiveBackground.tsx](../../src/components/shell/AdaptiveBackground.tsx) | Created in code, 2026-11-25 | Checked in Blossom light and dark | Pending |

Agent screenshots taken during review were not saved into this folder (the browser tool returns them in-session only).
