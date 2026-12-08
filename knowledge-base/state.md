# Current State

## Latest: English switch, admin privacy, photo attachments (2026-12-08)

User asked: does the app have English and Bulgarian (if not, add a switcher); make the admin panel respect privacy (the "Активност" tab logged everything); and make uploaded photos attach to the next message like ChatGPT/Claude.

- **Languages** ([architecture](architecture/overview.md#languages-bulgarian-and-english-2026-12-08)): there was no English. Now Profile → Settings → "Език / Language" switches Bulgarian ⇄ English instantly. All ~55 client files use `tr(bg, en)`; the server prompts, errors and ElevenLabs language follow `X-Lang`. Default labels saved as text follow the language (`localize()`). Also fixed: several spots that were still English in Bulgarian mode (History rows, Plan "of prep", onboarding estimate line, "Now:", schedule comparison, pager).
- **Privacy** ([architecture](architecture/overview.md#privacy-of-usage-data-2026-12-08)): events are anonymous counts of routines started/finished only. Chats, photos, logins, sign-ups and bug reports are no longer logged. `/admin/activity` is now "Usage" (anonymous daily totals); the overview shows a privacy note instead of the per-person feed; the user drawer no longer shows activity or app-data counts. New Profile toggle "Anonymous usage stats" (on by default).
- **Photo attachments**: camera, picker, drop and paste attach the photo to the composer (thumbnail with ✕); the next typed or spoken message sends both. Send works with the photo alone.
- Checks run: `tsc --noEmit` (app + server) and `eslint src` pass. In the browser (signed in as the QA account, existing dev server on :3000): switched to English and back; scanned Today, Calendar, History, Inspiration, Plan, Profile and the 404 page for leftover Cyrillic (only saved user content remained; fixed memory-category and risk labels that were frozen at import); attached a generated timetable image → chip appeared, nothing sent, typed a question → one message with photo + text, Bibi replied in English with an import card; on-device reply in English; `POST /events` with `pip_chat` → 400, with extra `meta` → stored without it; `/admin/usage` as non-admin → 403; old `/admin/activity` API → 404; login error in English with `X-Lang: en`.
- Not verified: the admin pages visually (the QA account is not an admin); dark mode in English; `npm run build`; server `npm run build` (would crash the running watcher).
- **Needs the user's OK:** anonymising/deleting old `activity_events` rows saved before the change (they may hold user ids and details; they are never shown). The agent's automatic clean-up was blocked as destructive.
- Server-rendered `<title>`/metadata stays Bulgarian. English users may see Bulgarian for a moment on a hard reload (language is applied after hydration).
- **Photo reads failing with "Не успях да я видя точно сега"** (user report, same day): that text was the catch-all for any server error, so the real reason was hidden. The user's low-res screenshot and synthetic timetables all returned 200, so the exact failure of their full-size photo was not reproduced. Likely causes for a dense timetable: the Next `/api` proxy's 30s default timeout, the 60s model timeout, or the 2,500-token reply cap (one JSON block per lesson). Fixed: `experimental.proxyTimeout: 240_000` in [next.config.ts](../next.config.ts); the photo read allows 8,000 tokens and 100s, retries once on timeouts/upstream errors, and returns a specific reason (`photoError()` in [pip.module.ts](../server/src/pip/pip.module.ts)); the client shows that reason, or "took too long" on a proxy 500/504, or the status code. Prompt asks to leave out teacher names. Checked: a 48-lesson synthetic timetable via the proxy → 200, 48 blocks, 19s. Bibi still can't delete existing calendar items from a chat request (she says so).
- Changes recorded in the accompanying commit.

## Latest: Bulgarian app, Bibi, chat history, voices, timetable and photo fixes (2026-12-08)

User asked for: chat history, a fixed dropdown, a different font, voice options for non-admin users, correct local time, the app in Bulgarian, a fix for "the timetable problem", and Pip renamed to Bibi. They said an ElevenLabs key was added, and that their images weren't accepted.

- **Bulgarian everywhere** (see [decisions](decisions.md)): all pages, admin included, the on-device brain ([brain.ts](../src/lib/brain.ts), Cyrillic-safe word matching), Bulgarian activity/occasion keywords ([activities.ts](../src/lib/activities.ts)), server prompts ("always reply in Bulgarian"), server error messages for auth/photos/TTS. Gender helpers in [i18n.ts](../src/lib/i18n.ts). Saved English labels and sample titles are migrated on load (`migrate()` in [store.ts](../src/lib/store.ts)). Speech recognition and browser speech use `bg-BG`; ElevenLabs gets `language_code: "bg"` on turbo/flash v2.5 models.
- **Pip → Биби** in all visible text and AI prompts. Code names unchanged. The pitch deck in `presentation/` still says Pip (not touched).
- **Time**: `fmtClock`/`clockParts` are 24-hour (no am/pm); dates use `bg-BG` ([time.ts](../src/lib/time.ts)). The client was already on local time. The bug was the LLM: it never got the time and guessed. Its context now has local date/time/time zone + today's remaining calendar ([PipProvider.tsx](../src/components/assistant/PipProvider.tsx)). Also fixed: the latest message was sent to the LLM twice.
- **Chat history**: `chatHistory` threads in the store, `newChat` / `openChat` / `deleteChat` in [actions.ts](../src/lib/actions.ts), a history view and "Нов разговор" in [AssistantPanel.tsx](../src/components/assistant/AssistantPanel.tsx).
- **Dropdown**: new [Dropdown.tsx](../src/components/ui/Dropdown.tsx) (themed listbox, keyboard, flips upwards) replaces every native `<select>`.
- **Fonts**: see [decisions](decisions.md) and [themes](design/themes.md). With `lang="bg"` the fonts use Bulgarian letter shapes; if the user prefers Russian-style letters, use a different `lang` on `<html>` or `font-feature-settings: "locl" 0`.
- **Voices for everyone**: Profile → "Гласът на Биби" ([VoicePicker.tsx](../src/components/settings/VoicePicker.tsx)), `GET /api/voices`, `voiceId` on `/api/tts` ([tts.module.ts](../server/src/tts/tts.module.ts), [elevenlabs.service.ts](../server/src/ai/elevenlabs.service.ts)). Found: the configured default voice (`ELEVENLABS_VOICE_ID`, "Rachel") is **not on the account**, so every TTS call failed. The server now falls back to the admin setting, then the first female account voice (Sarah). The key is on the **free plan**: library voices (Georgi and Moonglow, both Bulgarian, plus Zara) return "Free users cannot use library voices via the API". The server probes once and hides them. The key also lacks `user_read` (harmless).
- **Timetable (week view)** ([calendar page](../src/app/(app)/calendar/page.tsx)): overlapping blocks now share the column side by side (they were drawn on top of each other), the first hour label shows, short blocks show "time + title" on one line, clicking a block opens its edit sheet, the now-line and positions are DST-safe, and the week label reads "7 – 13 декември". Day view titles wrap to 2 lines instead of truncating. **Assumption:** the user did not say what "the timetable problem" was; these were the visible defects. Photo import is the other candidate (below).
- **Photos not accepted**: the server read every test image fine (to 1.3 MB). The likely cause is the browser: iPhone HEIC photos can't be decoded by Chrome/Edge on Windows, and the file picker hid `.heic`. Now: the picker accepts `.heic/.heif/.pdf`; HEIC, PDF, non-image and >40 MB files get a clear Bulgarian explanation; photos can be dragged onto Bibi's panel or pasted with Ctrl+V; more error codes are explained. Installing `heic2any` (real HEIC conversion) was **blocked by the permission check**; ask the user before retrying.
- Checks run: `tsc --noEmit` (app + server), `eslint src`, `npm run build` all pass (server `npm run build` not run, because it crashes the running watcher). curl: `/api/voices` (21 voices), Bulgarian TTS 200, Bulgarian chat stating the correct local time. Brain phrases tested with a jiti script. In the browser (1440×900): Today, Calendar week with an overlapping block, chat send → new chat → history → reopen, Profile dropdown (mouse + keyboard), voice select + preview (TTS 200) as a normal user, HEIC drop message, JPEG timetable drop → import card with correct Bulgarian weekdays.
- Test account: `QA_EMAIL`/`QA_PASSWORD` in [server/.env.example](../server/.env.example) (local only; its account name shows as "???" because it was created through a shell with the wrong encoding).
- Haiku QA (medium) was started but **stopped by the user** before it reported; its only result was that chat history persists across reload. Re-run it when convenient.
- Changes recorded in the accompanying commit.

## Latest: simple pitch deck (2026-12-07)

- At the user's request, the old animated deck and PowerPoint export in `presentation/` were deleted (git-ignored, so they can't be recovered) and replaced with a simple 5-slide vanilla deck in the Blossom style, using the new Pip and logo. See [pitch deck](product/pitch-deck.md).
- Checks run: `tsc` and `npm run build` succeed. The agent reviewed every slide in the browser pane at 1600×900. Haiku QA not run.
- 2026-12-08: added a PowerPoint version (`npm run pptx` → `presentation/BeeReady.pptx`). It passes validate.py, and all 5 slides were rendered through real PowerPoint and reviewed.
- Open: user review of the content and look.

## Latest: v5 mascot redraw + new logo (2026-12-07)

- User uploaded a logo image ([beeready-logo-cloud-bee-ref-v1.webp](references/beeready-logo-cloud-bee-ref-v1.webp)) and asked to "completely remake the mascot models" in that style and make it the logo.
- Done (see [themes: mascots and logo](design/themes.md#mascots-pip-skins)):
  - Pip is now flat sticker art in the shared [pipArt.tsx](../src/components/mascot/pipArt.tsx), which the animated [BeeMascot.tsx](../src/components/mascot/BeeMascot.tsx) and the logo both use. All 4 skins (Bumble, Petal, Honey, Kitty) were redrawn. `MascotSkin` is now flat colours only ([themes.ts](../src/lib/themes.ts)). The motion model and moods are unchanged.
  - Logo built in code ([Wordmark.tsx](../src/components/brand/Wordmark.tsx)): the full `LogoLockup` (script "BeeReady" on a cloud with Pip) is on `/`, the header `Wordmark` is Pip plus the script name, and the favicon is [icon.svg](../src/app/icon.svg). The stock `favicon.ico` was deleted. Dancing Script was added as `--font-script`. The auth screen's hexagon behind Pip is now the cloud.
- Checks run: `tsc --noEmit` and eslint on the changed files are clean. The agent viewed every skin and mood enlarged in the browser, plus the lockup next to the reference, and tweaked the wing lines, eyes, flower and text weight. **Haiku QA (medium)** passed Pip on Today, Calendar, Profile and 404, every skin and mood, the script font at 1280 and 375 px, `/icon.svg` (200, svg) and the console (no errors). Its "/live is blank" finding is just `/live` redirecting to `/today` when no routine is running (agent checked).
- Open: user review of the new look. At 375 px on /profile the floating Pip covers the end of the "Look & feel" subtitle (an existing layout issue; Pip's size didn't change). The 404 page still puts Pip in a hexagon cell. Dark mode was not properly checked. Unused `--logo-*` tokens remain in globals.css. Nothing committed.

## Pip logo concepts (2026-12-07)

- Saved three new PNG concepts. Scallop Sketch follows the centered, front-facing Pip beneath the scalloped outline in the uploaded drawing. Ready Bell makes Pip’s body a notification bell. Wingbeat echoes Pip’s heart-shaped wing in the first B. [Concepts, source images, and prompts](references/beeready-pip-logo-concepts.md).
- Visually reviewed each logo for the BeeReady spelling, Pip’s identifying features, and the intended composition. User selection and app integration are pending.


## BeeReady logo exploration (2026-12-07)

- Saved three PNG concepts featuring Bumble Pip and preserved the user's original sketch. Sketch Emblem follows the sketch's tilted bee, handwritten lettering, and scalloped outline. Minute Dial and Takeoff explore a clock face and a flight trail joined to the wordmark. [Concepts, source images, and prompts](references/beeready-sketch-logo-concepts.md).
- Visually checked all three for the BeeReady spelling, Pip's identifying features, and the intended composition. The Minute Dial cream tail blends slightly into the background. Logo selection and app integration are pending.

## Latest: v4 look + productivity calendar + schedule photos (2026-12-07)

- User asked for: the look from their pink mock-up "for girls", "something just as cool" for neutral and for men, a real productivity calendar, and uploading images (school programme, work schedule) to Pip so it fills the calendar. Codex was offered for image assets; not used (all ornaments are themeable SVG).
- Done:
  - Themes ([themes](design/themes.md)): Blossom rebuilt from the mock-up (rose button, wine ink, cherry branch + bow, heart markers, stitched "lace" cards); Honeycomb is now the neutral theme (hexagons, daisies); Grove is the men's theme (forest green/stone, peaks, pines, contour lines, diamond markers). Onboarding: woman → Blossom, man → Grove, others → Honeycomb. [Ornaments.tsx](../src/components/theme/Ornaments.tsx), tints and `.card-soft`/`.tint-card` in [globals.css](../src/app/globals.css).
  - Navigation: 5 tabs (Today, Calendar, History, Inspiration, You); on mobile Pip floats above the tab bar except on Today.
  - [/today](../src/app/(app)/today/page.tsx) rebuilt like the mock-up: greeting + flourish, "Your day is planned!" summary, Next up (prep routine with play, or next calendar block with a tick), Today at a glance bubbles, "Pip is here to help" bar.
  - [/calendar](../src/app/(app)/calendar/page.tsx): Day timeline, Week grid, Month dots, add/edit sheet, ticks, sample week. See [architecture](architecture/overview.md#calendar-and-schedule-photos-v4-2026-12-07).
  - Pip reads schedule photos: composer image button, "From photo" buttons, `POST /api/pip/read-schedule` (vision model), import card with checkboxes → calendar.
- Fixed along the way: the mobile logo hexagon was invisible (shared SVG gradient id with the hidden desktop copy); **`.surface-*` set `position: relative` outside Tailwind's layers, which overrode `fixed`** and pushed the mobile Pip sheet off-screen (pre-existing); surfaces, `.btn-honey` and the new card classes now live in `@layer components`.
- Checks run:
  - `tsc --noEmit` and `eslint src` clean; `server` builds.
  - Agent in the browser (375–400px): Today and Calendar in all three themes; week/month views; real photo → AI → import card → "Add 5 to calendar" stored the right weekly items. First run put Monday classes on Sunday/Tuesday (model mixed up numeric weekdays); fixed by asking for day names and mapping them server-side, then re-tested: all 8 blocks on the correct days.
  - **Haiku QA (medium)**: tab bar, Today, add-sheet validation, ticks, week/month navigation, theme ornaments (Blossom/Honeycomb/Grove light, Grove dark), photo import and console (no errors) PASS. Bugs found and **fixed + re-checked by the agent**: Pip sheet offset on mobile (high), Calendar title under the Today pill, weekday chips overflowing the sheet, no focus trap / no focus return in the sheet (root cause: the page's 1s clock re-ran the effect), "Appointment" chip overflow, day-view titles truncating, floating Pip covering the last block. Not changed: the "Pip is here to help" bar at 768px (intended: there is no desktop Pip panel below 1024px).
- Not verified: Blossom dark and Honeycomb dark (QA's dark toggle got flaky); an intermittent stale palette for a few seconds after switching theme (QA, not reproduced); the week grid is cramped on desktop next to the Pip panel (scrolls). Haiku QA was not re-run after the fixes.
- Dev note: after editing globals.css the Turbopack dev server sometimes keeps serving old CSS; restart `npm run dev`. Running `npm run build` in `server/` while `start:dev` watches wipes `dist/` and crashes the watcher; restart it.
- Test account: `qa.calendar@beeready.local` (local only; has the sample week, a few photo blocks and one ticked block).
- Bow v2 (same day): user said the bow was "too 3d and not stylised and doesnt have details and its too bubbly" and wants a coquette look. `Bow` in [Ornaments.tsx](../src/components/theme/Ornaments.tsx) is now flat line art: outlined slim loops with shaded insides and folds, a stitched line, a pinched knot with a pearl, long tails with V-notches. Checked enlarged in the browser; user approval pending.
- Changes recorded in the accompanying commit.

## Latest: 404 page (2026-12-01)

- Done: [not-found.tsx](../src/app/not-found.tsx), shown for unmatched URLs: "4 ⬡ 4" with a concerned Pip in the honeycomb cell, "This page flew off", links to home (`/`) and `/plan`.
- Checks run: `tsc --noEmit` and eslint on the file are clean. Agent viewed it in the browser (Blossom light, 1024px). **Haiku QA (medium)**: unknown URLs (HTTP 404 and title), widths 320–1440 plus 844×390, light/dark in all three themes (set via JavaScript), signed-out link targets, keyboard focus and console all PASS.
- Not checked: the links while signed in. User review of the look and wording pending.

## Cartoon logo exploration (2026-12-01)

- Used the app's default Bumble Pip as the reference for an illustrated wordmark and icon. The [concept record](references/beeready-cartoon-logo-concepts.md) contains Pip Peek v1 and v2, Pip Perch v1, and visual review of each. Pip Peek v2 places the bee below the B with an upward gaze and a mauve glint. Pip Perch uses a lower-right placement and a mauve swoop.
- User selection pending. These are raster concept boards for comparison.

## Bulgarian pitch deck (2026-12-01, superseded by the simple deck)

- Done: a standalone animated presentation in `presentation/` (Vite + React + Motion; its own package.json, kept out of the website bundle at the user's request). It has 6 slides (title with author, idea, how it works, inspiration, tech with logos, thanks), a honeycomb wipe and Pip flying between slides. It builds to one offline `dist/index.html` and has an "Изтегли PowerPoint" button (native pptxgenjs slides with honeycomb transitions and entrance animations). See [pitch deck](product/pitch-deck.md).
- Checks run:
  - `tsc` clean, `npm run build` OK.
  - The Node and browser-built .pptx both open in real PowerPoint via COM (6 slides, animations and transitions recognised); slide PNGs reviewed.
  - Agent reviewed every web slide in the browser pane.
  - **Haiku QA (medium)**: navigation, rapid keys, progress hexes, console, PPTX export and 844×390 scaling all PASS. It found a stage-scroll bug when clicking the progress hexes, plus three tight labels. All **fixed**: `overflow: clip` on the stage (re-checked: scrollTop stays 0), and the labels re-checked in the browser and in the PPTX.
- Open:
  - User/Iva review. The inspiration slide wording is the agent's, not Iva's own story.
  - The PPTX uses Georgia/Segoe UI (not the web fonts).
  - Motion and Web Speech tiles use neutral glyphs (no official icon in Simple Icons).
  - Changes recorded in the accompanying commit.

## Latest: gender/age-aware onboarding + Pip's questions (2026-11-26)

- Done: gender + age range in onboarding's "About you" step, right after the name (moved from sign-up at the user's request; saved to the account), tailored occasions / activities / hair copy, new `shave` activity and Shave and Household steps, a "Pip asks" step with LLM-written follow-ups (`/api/pip/onboarding-question`) and a built-in fallback pool, and a new **Grove** theme. Picking Woman selects Blossom (still the app default) and Man selects Grove, live. See [onboarding](product/onboarding.md) and [themes](design/themes.md#theme-3--grove-2026-11-26-not-yet-approved).
- Incident: an agent script truncated `src/app/globals.css` (an encoding error after opening it for writing). It was rebuilt exactly from the earlier session's scratchpad pieces plus its recorded edits (same 497 lines and brace positions as before), and Grove was then added.
- Checks run: `tsc --noEmit` and `eslint src` are clean; `server` builds. curl: signup stores gender/age, an invalid gender gets a 400, `PATCH /auth/me` works, and the onboarding-question endpoint returned a real OpenRouter question (a key is now configured). In the browser (before the move to onboarding): signing up as a man set `data-palette="grove"`. After the move: tsc and eslint only.
- **Not verified:** the dev server on :3000 (pid from a terminal, not this session) kept serving the old CSS after the restore, so Grove's look and the full onboarding flow were not seen in the browser. It needs a restart. Haiku QA has not run.
- Test accounts added: `qa.gender1@`, `qa.gender2@beeready.local`.

## Logo exploration (2026-11-26)

- Generated three directions using the Blossom palette: Pip in Flight, Ready Check, and Blossom B. The first Ready Check image was revised so the check sits inside the bee’s body. The [concept record](references/beeready-logo-concepts.md) links all four images and contains the prompts and visual findings.
- User selection is pending. The images are concept boards for comparison.

## Latest: Kitty mascot (2026-11-26)

- User asked for "a new mascot - a kitty". Added a **Kitty** skin ([themes](design/themes.md#mascots-pip-skins)): cream kitten, mauve tabby marks, pink ears and nose, whiskers, paws, a tail with a plum tip and a ribbon bow on the right ear. It is a different body plan (`species: "cat"`), not just colours: no wings, antennae or bands. Ears reuse the antenna motion, the tail has its own per-mood motion, whiskers twitch. Reduced motion is respected.
- No theme suggests Kitty yet; pick it in Profile → Pip's look. The mascot picker grid is now auto-fill so five options fit.
- Checks run: `tsc --noEmit` and eslint on the changed files are clean. Agent viewed it in the browser (other session's dev server on :3000): picker selection, the assistant panel avatar, idle and success states enlarged. Haiku QA was **not** run for this change.
- Open: user approval of the kitty's look; whether a theme should default to it.


## Latest: v3 themes + mascots (2026-11-25, third session)

- User feedback: the app looked "too much like a learning app rather than productivity app for women". They supplied a palette card and a bumblebee photo, then asked for **custom themes and custom mascots** with that palette as the first theme.
- Done: a theme system ([themes](design/themes.md)). **Blossom** is the new default (mauve/heather/soft black, Playfair Display + DM Sans, blossom backdrop, soft-black primary button). **Honeycomb** is kept as Theme 2. Both have light and dark modes. Pip has three skins (Bumble, Petal, Honey) plus "Match theme". The pickers are in Profile → Look & feel. Hard-coded colours in components were replaced by role tokens (`on-honey`, `scrim`, `--btn-*`, `--logo-*`).
- Checks run: `tsc --noEmit` and `eslint src` are clean. In the browser (the other session's dev server on :3000): Today, Profile pickers, live switching between themes, Blossom dark, the live routine and all three skins at a large size. Fixed a hydration mismatch (float rounding in the blossom SVGs) and Bumble's clipped tail. Haiku QA (medium) results:
  - PASS: theme switching, Pip skins plus persistence, dark mode on /profile and /today, no leftover honey colours in Blossom on /today, /plan, /history, /inspiration, /live and /admin.
  - QA reported a hydration error on every page. Agent check: the server HTML now has rounded values (`cy="4.66"`), and the logged values were the old unrounded ones, so these were stale console entries.
  - Theme cards were clipped at 1024px. **Fixed** (auto-fit grid) and re-checked.
  - **Fixed afterwards** (checked in the browser):
    - /live Done button: the label never wraps. The "· then …" hint is shown only when the button is wide enough, using a container query in [LiveParts.tsx](../src/components/schedule/LiveParts.tsx). Hidden at 1024px, shown at 1440px.
    - Mobile dock: content now fades into the paper colour behind the dock and Pip's perch ([Navigation.tsx](../src/components/shell/Navigation.tsx)), so card text no longer clashes with Pip.
  - Not an issue: the /inspiration Search button looks grey only because it is disabled while the field is empty.
    - Server sync of settings was not confirmed by QA.
- Open: the user should approve Blossom and especially the Playfair heading font (v1 feedback rejected a "Claude-like serif"). Activity colours in [activities.ts](../src/lib/activities.ts) are still fixed pastels, the same in every theme.

---

Updated: 2026-11-25 (second session: v2 redesign + backend).

## Active objective

BeeReady v2. Respond to the user's feedback on v1:

- Redesign away from the dark, glassy, serif look.
- Fix Pip's jerky flight and the `/today` instant-navigation error.
- Add a NestJS + Postgres (Docker) backend with login/signup, an admin dashboard and bug reports.
- Embed Pinterest per routine step.
- Wire up OpenRouter and ElevenLabs keys.

## Completed this session

- **Redesign "Honeycomb"** ([design direction](design/direction.md)):
  - Light by default; dark is opt-in only.
  - Flat outlined `surface-*` cards and a `.btn-honey` button replace glass.
  - Bricolage Grotesque + Figtree replace Instrument Serif + Geist.
  - Honeycomb backdrop.
  - Classes were renamed across components (`glass-*` → `surface-*`, `honey-glass` → `btn-honey`, `serif` → `display`). `GlassSurface` and `CategoryArt` were removed.
- **Pip flight bug fixed:** one continuous hover with spring-eased per-mood poses ([BeeMascot.tsx](../src/components/mascot/BeeMascot.tsx)).
- **Instant-navigation error fixed:** layouts always render children, and pages that read the clock guard the server render (see [architecture](architecture/overview.md#instant-navigation-validation-next-16-cachecomponents)).
- **Backend** in `server/` (built by a subagent): NestJS 11, TypeORM, Postgres 17 in Docker (port 5433). It covers auth (httpOnly JWT cookie), state sync, events, bug reports, the admin API, inspiration boards, the OpenRouter chat proxy and the ElevenLabs TTS proxy. Next's `/api/tts` route was removed. `/api/*` is now rewritten to the backend.
- **Frontend accounts:** `/login`, `/signup`, an auth store, server sync of app state, an offline fallback banner, and sign-out in Profile.
- **Admin console** `/admin`: overview with charts, users (drawer with promote, disable, delete), bugs (status and a note to the reporter), activity, and Pinterest boards.
- **Bug reports:** a dialog from the side nav and Profile, plus "Your bug reports" with status and the team's note.
- **Pinterest:** official board widget embeds on Inspiration and for the current step in the live routine, with search links. A subagent verified the default boards.
- **Pip + OpenRouter:** unmatched chat goes to `/api/pip/chat`.

## Verified (checks actually run)

- `npx tsc --noEmit` and `npx eslint src` are clean. `next build --experimental-build-mode=compile` succeeds (all routes). `server` `npm run build` succeeds.
- Backend subagent: 40 curl checks pass against the live server and the Docker DB (auth, state, bugs, admin, guards, boards, the 413 body limit, CORS).
- Agent in the browser:
  - Signup → Today; the state reached Postgres.
  - Login redirect works.
  - The admin overview renders.
  - The Pinterest board renders on Inspiration.
  - The dev overlay shows no Issue/Insight on /today, /plan, /history, /inspiration, /profile and /admin after a reload.
- **Haiku 5.5 QA (medium)**: flows 1–6, 8, 9, 11 and 12 PASS. Flow 7 failed on one bug: /admin/bugs sent `severity=` and got a 400. That is **fixed and re-checked**. Also fixed from QA:
  - Bug form hints.
  - Activity meta separator.
  - Users sort labels and column naming.
  - Chart tooltip wrapping.
  - Profile layout at 1024px. This fix was not re-tested by QA.

## Known issues / not done

- **Real OpenRouter and ElevenLabs calls are untested.** No keys are configured. Without keys, the fallbacks were tested.
- Voice input is still untested in the pane (the microphone is blocked).
- QA noted that Pip showed a "listening" mood for about 2.6s after speaking without user input. Not reproduced or investigated.
- `pip_chat` events are only logged when the LLM answers, so they don't show up without a key.
- Pre-existing minors from QA:
  - The /plan "1444 min short" wording when no time is set or the time has passed.
  - The live "Up next" subtitle reads "Out the door".
  - Some times lack AM/PM.
  - Every page has the same document title.
- The sign-in fade-in seemed slow in the QA browser (probably throttling; not confirmed).
- TypeORM `synchronize` is used in development. **Migrations are needed before production.**
- Local test data in Docker Postgres: `iva.smoke1@`, `qa1@` and `qa2@beeready.local` (test users, demoted to `user`), plus the bootstrap admin from `server/.env`. Delete them with `npm run db:down` plus removing the volume, or from /admin/users.
- Nothing is committed. All work is uncommitted on `master`.

## Open questions for the user

- Approve or adjust the "Honeycomb" look.
- Which OpenRouter model and ElevenLabs voice to use (set them in `server/.env`).
- Are the default Pinterest boards OK? They can be changed in /admin/boards.

## Next actions

1. The user adds `OPENROUTER_API_KEY` / `ELEVENLABS_API_KEY` to `server/.env` and restarts the API. Then test Pip's chat and voice.
2. Commit when asked.
3. TypeORM migrations; password reset; email verification (if wanted).
