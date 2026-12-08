# Architecture overview

Last verified: 2026-11-25, v2 session. Passing: `npx tsc --noEmit`, `npx eslint src`, `next build --experimental-build-mode=compile`, and the backend agent's 40 curl checks.

## Stack

- Next.js **16.4.6** (App Router, Turbopack), React **19.3**, TypeScript, Tailwind CSS **4.3** (CSS-first config in `globals.css`, no `tailwind.config`).
- `motion` **14.14** (Motion for React, imported from `motion/react`), `lucide-react` icons.
- No component library. Every component is custom.
- **Backend:** NestJS 11 in [server/](../../server/), with TypeORM and Postgres 17 (Docker, [docker-compose.yml](../../docker-compose.yml), host port 5433). See [server/README.md](../../server/README.md) for setup and the full endpoint list.
- Next 16 has breaking changes. Read `node_modules/next/dist/docs/` before using unfamiliar APIs (see the rules block in [AGENTS.md](../../AGENTS.md)).

## Routes ([src/app](../../src/app))

| Route | File | Notes |
| --- | --- | --- |
| `/` | `page.tsx` | Redirects: signed out → `/login`, no profile → `/onboarding`, otherwise → `/today` |
| `/login`, `/signup` | `login/page.tsx`, `signup/page.tsx` | Shared [AuthShell](../../src/components/auth/AuthShell.tsx). `?next=` is honoured, same-site paths only |
| `/onboarding` | `onboarding/page.tsx` | Requires sign-in. Name is prefilled from the account |
| `/today`, `/calendar`, `/plan`, `/history`, `/inspiration`, `/profile` | `(app)/…` | `(app)/layout.tsx`: [useRequireAuth](../../src/components/shell/useRequireAuth.ts), side nav, dock, assistant |
| `/live` | `live/page.tsx` | Full-screen live routine. Requires sign-in. Predicted Pinterest ideas for the current step. Routines more than 3h past their leave time show a "from earlier" card (save or discard) instead of a live countdown |
| `/admin`, `/admin/users`, `/admin/bugs`, `/admin/activity`, `/admin/ai` | `admin/…` | Admin console, role `admin` only (also enforced by the API) |
| `/api/*` | `next.config.ts` rewrite | Proxies to the NestJS backend (`BACKEND_URL`, default `http://localhost:4000`) |

### Instant-navigation validation (Next 16 `cacheComponents`)

Layouts must always render `{children}`. If a layout returns early (for example a blank div while hydrating), Next reports "segment was dropped from rendering". That was the `/today` error. Both `(app)/layout.tsx` and `admin/layout.tsx` render the page every time. Pages return `null` until the store has a profile. Admin data hooks wait for `AdminReadyContext`. Pages that read the clock (`new Date()`, `useNow`) must return before doing so while `now === 0` (server render). `/inspiration` was fixed for this.

## Accounts, sync and the store

- [src/lib/api.ts](../../src/lib/api.ts) is a same-origin fetch wrapper. It throws `ApiError(status)`, with status 0 when the network fails.
- [src/lib/auth.ts](../../src/lib/auth.ts) is an external store with `status`: `loading | authed | anon | offline`. The session is an httpOnly JWT cookie (`br_session`) set by the backend. **offline** means status 0 or a 5xx from the proxy. The app then keeps working from localStorage and shows [OfflineBanner](../../src/components/shell/OfflineBanner.tsx).
- **Sync:** after sign-in, `GET /api/me/state` replaces the local store. If the server has no state and this device's local profile has no owner (`localStorage["beeready:owner"]`), the local profile is adopted and uploaded. Every store change is debounced (1.2s) into `PUT /api/me/state`. Signing out flushes, clears local state and drops the owner, so a second account never sees the first one's data.
- `track()` sends only `routine_started` / `routine_finished` (type, no details) and is skipped when Profile → Settings → "Anonymous usage stats" (`settings.shareUsage`) is off. See [privacy](#privacy-of-usage-data-2026-12-08).
- Chat history: `chat` is the open conversation; `chatHistory` holds up to 30 archived threads (text and cards, no photos). "New chat" archives the current one; opening a thread swaps it back. Photo thumbnails stay on the device and are not synced.
- `localize(state, lang)` in store.ts rewrites default labels saved as text (activity labels, routines named after an occasion, sample titles) into the active language, on load, on server sync and when the language changes (`setLanguage()` in actions.ts). Text the person typed is left alone. See [languages](#languages-bulgarian-and-english-2026-12-08).
- [src/lib/store.ts](../../src/lib/store.ts): the client store (`useSyncExternalStore`) persisted to `localStorage["beeready:v1"]` as a local cache. `replaceState()` and `subscribeState()` serve the sync. `useNow()` is the shared 1-second clock and returns 0 on the server.

## Scheduling engine ([src/lib/scheduler.ts](../../src/lib/scheduler.ts))

- Plans work backwards: `start = eventAt − travel − Σ(activity minutes) − buffer`. "Leave at" = event − travel.
- `project(session, now)` gives the projected finish, slack before leaving, risk (`calm` / `tight` / `late`) and progress. An activity that runs over is assumed to need at least one more minute.
- `rebalance()` shortens upcoming steps towards their `minMinutes` (largest first, in proportion) when the projection is late, and records a `ScheduleChange` with a delta for each step and a human reason. Completing a step that ran over triggers it automatically (`completeStep()`).
- `planOptions()` gives the Unhurried / Balanced / Express alternatives.
- Learning: `finishSession()` stores a `HistoryEntry`, smooths each activity estimate (70% old / 30% actual), and writes a "learned" memory when an activity differs from plan by 4 minutes or more. `learnedEstimates()` and `predictionAccuracy()` feed the History screen.

## Account profile fields

- `users.gender` (`woman | man | nonbinary | unspecified`) and `users.age_range` (`under18 | 18-24 | 25-34 | 35-44 | 45-54 | 55+`), both nullable. Set by onboarding with `PATCH /api/auth/me` (`POST /api/auth/signup` also accepts them, optionally, but the form doesn't send them). Returned on the public user. TypeORM `synchronize` adds the columns in development; production needs a migration.
- `POST /api/pip/onboarding-question` (auth): `{ profile: string, asked: {question, answer}[] }` → `{ question, topic, options[] }`. 503 without an OpenRouter key; 502 on upstream failure or unusable JSON. See [onboarding](../product/onboarding.md).

## Pip's brain ([src/lib/brain.ts](../../src/lib/brain.ts))

- Deterministic on-device intent engine: `think(text, ctx) → { text, cards, mood, session?, fallback? }`. Plans, live commands, estimates, memories and inspiration stay on-device because they change the schedule.
- When no intent matches (`fallback: true`), [PipProvider](../../src/components/assistant/PipProvider.tsx) calls `POST /api/pip/chat`. That goes through OpenRouter on the backend with a short persona and context (name, tone, live routine, memories). With no `OPENROUTER_API_KEY` the backend returns 503, the client stops asking for the session, and the built-in help text is shown.
- The LLM context sent by the client includes the person's local date/time/time zone and today's remaining calendar blocks, so Bibi never guesses the time from the server or model. The server prompts make Bibi answer in the app language (from the `X-Lang` header).
- The brain understands Bulgarian (and English). JavaScript `` ignores Cyrillic, so it matches with Unicode lookarounds (`word()` / `stem()` helpers).
- Results are **structured cards** (`AssistantCard` in types.ts), rendered by [Cards.tsx](../../src/components/assistant/Cards.tsx).

## Voice ([src/lib/voice.ts](../../src/lib/voice.ts), [PipProvider.tsx](../../src/components/assistant/PipProvider.tsx))

- Speech-to-text: the browser's Web Speech API (`SpeechRecognition` / `webkitSpeechRecognition`). Unsupported browsers (e.g. Firefox) get a notice and fall back to typing.
- Mic amplitude: `getUserMedia` + `AnalyserNode` RMS → a Motion value that drives Pip's listening halo.
- Language: recognition and browser speech use `bg-BG`. ElevenLabs gets `language_code: "bg"` for turbo/flash v2.5 and v3 models.
- Voice choice (2026-12-08): `GET /api/voices` (auth) lists the server account's ElevenLabs voices, cached 10 min, `{configured, defaultVoiceId, items[]}`. The person's pick is `settings.voiceId` in the state blob and is sent as `voiceId` to `/api/tts`; the server only accepts voices on the account (`resolveVoice()`). Otherwise it uses the admin setting, or the first female account voice when that id isn't on the account. Library ("professional") voices are probed once and hidden if the key can't use them (free plan).
- Text-to-speech: `/api/tts` → backend → ElevenLabs with a WebAudio analyser driving Pip's mouth; falls back to `speechSynthesis` with simulated mouth movement. After the first 204 (not configured), the fallback is remembered.
- `PipProvider` owns the global mascot mood (listening > active mood > ambient mood > idle), the conversation, push-to-talk and the notices.
- Tap Pip = toggle listening; hold for 280ms or more = push-to-talk (release to send).

## Environment variables

Backend secrets go in **`server/.env`** (git-ignored; template [server/.env.example](../../server/.env.example)). Never commit values.

| Name | Required | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | Yes | Postgres (`postgres://beeready:beeready@localhost:5433/beeready` with docker compose) |
| `JWT_SECRET` | Yes | Signs session cookies |
| `PORT`, `NODE_ENV`, `CORS_ORIGIN` | No | Default 4000 / development / http://localhost:3000 |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ADMIN_NAME` | No | Admin account upserted on boot (an existing password is never overwritten) |
| `OPENROUTER_API_KEY`, `OPENROUTER_MODEL` | No | Pip's chat and idea prediction. The model is chosen in /admin/ai; the env value is only the initial default |
| `OPENROUTER_VISION_MODEL` | No | Model that reads schedule photos (must accept images). Default `anthropic/claude-haiku-5.5` |
| `ELEVENLABS_API_KEY`, `ELEVENLABS_VOICE_ID`, `ELEVENLABS_MODEL_ID` | No | Pip's voice. Voice and model are chosen in /admin/ai; the env values are only initial defaults |
| `PINTEREST_ACCESS_TOKEN` | No | Official Pinterest API v5 token for in-app search results (needs partner search access) |

Frontend (optional, `.env.local`): `BACKEND_URL` (default `http://localhost:4000`).

## Calendar and schedule photos (v4, 2026-12-07)

- Data: `calendar: CalendarItem[]` in the store ([types.ts](../../src/lib/types.ts)), synced with the rest of the state blob. Dates and times are local wall-clock strings (`YYYY-MM-DD`, `HH:MM`). `repeat` (weekdays, 0 = Sunday) makes an item weekly from `date` until `until`. `doneOn` holds the dates it was ticked off.
- [calendar.ts](../../src/lib/calendar.ts): expands items onto a day (`blocksOn`), adds BeeReady's own "Get ready for …" block and the event itself for each planned event, counts free time (8:00–22:00), converts photo results (`itemsFromImport`, weekly blocks start on this week's Monday) and builds the sample week.
- UI: [/calendar](../../src/app/(app)/calendar/page.tsx) (Day timeline, Week grid, Month dots) and the add/edit sheet [BlockEditor](../../src/components/calendar/BlockEditor.tsx). Today's summary, Next up and At a glance read the same blocks.
- Photos can also be dropped on Bibi's panel or pasted (Ctrl+V). HEIC (iPhone), PDF, non-images and files over 40 MB get a Bulgarian explanation before any upload (`imageProblem()` in image.ts). Chrome/Edge on Windows can't decode HEIC.
- Photos are **attachments** (2026-12-08, like ChatGPT/Claude): the camera, the picker, drag-and-drop and Ctrl+V all call `attachImage()` in [PipProvider](../../src/components/assistant/PipProvider.tsx), which checks and shrinks the photo and parks it in the composer (thumbnail chip with ✕). The next text or voice message sends photo + text together (`send()` → `sendPhoto()`); the text is optional, so Send works with the photo alone. The browser shrinks the photo to a 1600px JPEG ([image.ts](../../src/lib/image.ts), also drops EXIF) and keeps a 360px thumbnail in the chat (only the newest 12 thumbnails are persisted).
- `POST /api/pip/read-schedule` (auth, 20 per user per hour): `{ image: data URL, today, weekday, note? }` → `{ summary, blocks: [{ title, kind, weekdays? | date?, start, end, location? }] }`. The vision model returns day **names**; the server maps them to numbers (numeric indexes from the model were unreliable in testing). Nothing is saved server-side: Pip shows an import card and the person ticks what to add. 503 without an OpenRouter key, 413 over the 6 MB JSON body limit, 429 when rate-limited, 502 upstream failure.

## Pinterest

- **Only official APIs.** Pinterest forbids framing its search pages (`frame-ancestors 'self'`). Calling Pinterest's private internal search endpoint is scraping. The agent's sandbox blocked that as unauthorized access on 2026-11-25, and it is out of scope. In-app results therefore come from **Pinterest API v5 `GET /v5/search/partner/pins`** with `PINTEREST_ACCESS_TOKEN` (server-side, cached 1 hour). Partner search is a beta Pinterest grants per app, so a normal token may get a 403. The API then returns `{configured: true, error}`.
- **Prediction.** `POST /api/inspiration/ideas` takes the step kind, label, occasion, event title, minutes, style and style memories. It returns 1–4 Pinterest-style queries, plus `relevant: false` for non-visual steps (coffee, tidy…). It uses the admin-chosen OpenRouter model when a key is set (6s timeout, strict JSON), and deterministic rules otherwise. Cached for 1 day.
- **UI** ([Ideas.tsx](../../src/components/inspiration/Ideas.tsx)):
  - `StepIdeas` appears by itself, with no "show ideas" toggle: on the live screen for the current step (compact strip) and on Inspiration (one section per visual step for the chosen occasion and time).
  - It shows the predicted queries as chips, then a pin grid when results exist. Without results it shows the predicted searches as honeycomb tiles that open pinterest.com.
  - `PinterestSearch` is free in-app search with the same fallback.
- The premade board embeds (pinit.js, `inspiration_boards`, `/admin/boards`) were **removed** at the user's request.

## Admin console

`/admin` shows stats (users, active, routines, bugs), two 30-day single-series charts (sign-ups, routines finished; [Charts.tsx](../../src/components/admin/Charts.tsx)) and a privacy note. There is no per-person activity feed. Also:

- `/admin/users`: search, sort, pagination, and a detail drawer with promote, disable or delete. Admins can't act on themselves. The drawer shows only account facts (sign-up, last seen, last synced) and the person's bug reports, never their app data or activity.
- `/admin/bugs`: triage with status and a note to the reporter. Query params are built with `withQuery()`, which drops empty values because the API rejects `severity=`.
- `/admin/activity` ("Usage"): anonymous daily totals of routines started/finished for 7/30/90 days (`GET /api/admin/usage?days=`).
- `/admin/ai` ([page](../../src/app/admin/ai/page.tsx)):
  - Key status for OpenRouter, ElevenLabs and Pinterest.
  - **OpenRouter model picker:** live search of `openrouter.ai/api/v1/models`, a free-only filter, prices, and Use / Test.
  - **ElevenLabs voice picker:** "My voices" (needs a key) or the public **Voice library** (search, gender filter, sample playback, paging). "Use" adds a library voice to the account and saves it.
  - ElevenLabs speech model select, stability / similarity / style / speaker-boost tuning, and "Hear Pip" (a live TTS preview).
  - The choices live in the backend `app_settings` table and are read by `/pip/chat`, `/tts` and idea prediction. Secrets stay in `server/.env`.

## Bug reports

[BugReport.tsx](../../src/components/feedback/BugReport.tsx): `BugReportProvider` (root layout) and `useBugReport().openReport()`, opened from the desktop side nav and from Profile. Sends the title, description, severity, current path and user agent to `POST /api/bugs` (rate limit 10 per hour per user). `MyBugReports` lists the user's reports with their status and the admin's note.

## Languages: Bulgarian and English (2026-12-08)

- The switch is in Profile → Settings → "Език / Language" (`settings.language`, unset = Bulgarian). It applies instantly and syncs with the account.
- Copy is written inline as pairs: `tr("Нов разговор", "New chat")` from [i18n.ts](../../src/lib/i18n.ts). `locale()` gives `bg-BG` / `en-GB` (both 24-hour); `speechLang()` drives speech recognition and browser speech.
- [LanguageRoot](../../src/components/shell/LanguageRoot.tsx) (in the root layout) sets the module-level language **after hydration** and remounts the tree with a new key, so every `tr()` re-runs. Server render and first client render are always Bulgarian, so English users can see Bulgarian for a moment on a hard reload. Server-rendered metadata (`<title>`) stays Bulgarian.
- Rule: never call `tr()` at module level (it would be frozen in Bulgarian). Constants with copy are functions (`const NAV = () => [...]`) or objects with getters (`KIND`, `OCCASIONS`, `CAL_KIND`).
- The client sends `X-Lang` on every API call and TTS request ([api.ts](../../src/lib/api.ts), [voice.ts](../../src/lib/voice.ts)). The server reads it with `@Lang()` / `langOf()` ([common/lang.ts](../../server/src/common/lang.ts)) for prompts (chat, onboarding questions, photo replies), user-facing errors and the ElevenLabs `language_code`.
- Saved user content (old chats, typed titles, memories) stays in the language it was written in.

## Privacy of usage data (2026-12-08)

- `activity_events` rows are now only `type` + time: `EventsService.count()` stores `user_id = null`, `meta = null`. Only `routine_started` and `routine_finished` are accepted (`POST /api/events`, extra fields stripped).
- No longer logged at all: sign-ups, logins, Bibi chats, photos, bug reports (bug reports still exist in their own table).
- Admin API returns totals only: `/admin/stats`, `/admin/usage`. `/admin/activity` (the per-person feed) was removed; the user drawer no longer reads `user_states` content.
- **Open:** rows saved before this change may still carry a user id and details. They are never shown, but they were not deleted or anonymised (the agent's attempt to do that automatically was blocked as destructive; needs the user's go-ahead).

## Theming and atmosphere

- An inline preflight script in [layout.tsx](../../src/app/layout.tsx) sets `data-theme` and `data-atmosphere` on `<html>` before first paint. That prevents a flash, as described in Next's "preventing flash before hydration" guide.
- Light by default. Dark only when `settings.theme === "dark"`; legacy `auto` is treated as light.
- The atmosphere tint (`--glow-*`) is `@property`-registered, so changes cross-fade.

## Tooling

- `.claude/launch.json` defines `beeready-dev` (`npm run dev`, port 3000) and `beeready-api` (`npm run start:dev --prefix server`, port 4000).
- Root scripts: `db:up`, `db:down`, `api`, `api:install`. The root `tsconfig.json` and ESLint config exclude `server/`.
