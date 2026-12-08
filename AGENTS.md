<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# BeeReady — Project Guide

## Project idea

BeeReady is a voice-first personal preparation assistant. It helps people get ready for events (work, dates, dinners, the gym, school runs) through natural conversation, a personalised schedule worked out backwards from when they need to leave, and calm real-time guidance while they get ready.

The assistant is a bee mascot called **Биби (Bibi)**, formerly Pip (code identifiers such as `PipProvider` keep the old name). Bibi is the product's interface, not just a logo. It listens, thinks, speaks, celebrates and reacts to schedule changes.

Intended users: everyday consumers who lose track of time while getting ready (hair, make-up, outfits, packing), especially when attention is on a mirror rather than a screen.

## Goals and boundaries

- A distinctive, polished consumer product with its own identity. It must not look like a generic AI/SaaS dashboard or a chatbot. See [design direction](knowledge-base/design/direction.md).
- Core flows: smart onboarding, Today (home), planning a routine, the **live routine** (flagship), conversing with Pip by voice or text, history and insights, AI memories, Pinterest inspiration.
- Stack (user requirement): Next.js 16 App Router, React 19, TypeScript, Tailwind CSS 4, Motion for React, Lucide icons, custom SVG for mascot and charts. **No shadcn/ui or other pre-styled component libraries.** All components are built from scratch.
- Backend (user requirement): **NestJS** in `server/`, **Postgres via Docker** (`docker-compose.yml`). Accounts (login/signup), an admin dashboard (`/admin`), a bug report system, and per-step **embedded Pinterest** inspiration.
- Design (user feedback, v2): light by default, **no dark background by default, no glassmorphism, no Claude-like serif**; honeycomb patterns welcome. See [design direction](knowledge-base/design/direction.md).
- The user gave full creative freedom over palette, type, layout and mascot (the second "creative direction" brief supersedes the first, more prescriptive spec). See [decisions](knowledge-base/decisions.md).
- Out of scope (user brief): Pinterest scraping, Pinterest account sync, digital wardrobes.
- **Testing preference (user):** run any testing/QA through a subagent using model **Haiku 5.5** at **medium** effort.

## Knowledge-base workflow

- Start each session with this file, [the topic index](knowledge-base/index.md) and [current state](knowledge-base/state.md). Read additional documents relevant to the work.
- Maintain durable project knowledge as work progresses: requirements, findings, decisions, design direction, setup, known issues and verification. Link to code instead of copying it.
- Topic areas live in `knowledge-base/product/`, `knowledge-base/design/` and `knowledge-base/architecture/`. Add new areas only when the project needs them, and link them from the index.
- Distinguish confirmed facts, assumptions, proposals and unresolved questions.
- Update [state](knowledge-base/state.md) before handoff with work done, checks actually run, open issues and next actions. Log consequential choices in [decisions](knowledge-base/decisions.md).
- `CLAUDE.md` points to this file. Keep shared rules here only.
- Never store API keys or secrets in these files; document variable names only (see [architecture](knowledge-base/architecture/overview.md)).

## Images and collaborative design

- Save copies of all uploaded and created project images, including revisions, in `knowledge-base/references/` with versioned filenames. Never overwrite originals or approved versions.
- Maintain [the image index](knowledge-base/references/index.md) with provenance, intended use, prompts, feedback and status.
- Load the `collaborative-image-design` skill for image creation or editing. Keep agent review and user approval separate.

## Project-specific working instructions

- Commands: `npm run dev` (frontend, port 3000), `npm run db:up` (Postgres in Docker, port 5433), `npm run api` (NestJS, port 4000), `npm run build`, `npm run lint`. Backend: `cd server && npm run build`. Pitch deck (separate project, keep it out of the app bundle): `cd presentation && npm run dev` (port 5180) / `npm run build` (single-file `dist/index.html`).
- Secrets (OpenRouter, ElevenLabs, JWT, admin bootstrap) live in `server/.env` only. Document names, never values.
- Design tokens live in [src/app/globals.css](src/app/globals.css). Use the tokens, the `surface-1/2/3` classes, `.btn-honey` and `.display` instead of ad-hoc colours or fonts. **The app is themeable** (`data-palette` × light/dark; default theme "Blossom"): never hard-code a theme colour, use role tokens such as `text-on-honey`, `bg-scrim/30`. See [themes and mascots](knowledge-base/design/themes.md).
- Language (user, 2026-12-08): the app is **Bulgarian by default with an English switch** (Profile → Settings). Write every new UI string, Bibi reply and error as a pair: `tr("Български", "English")` from [src/lib/i18n.ts](src/lib/i18n.ts); never call `tr()` at module level (use a function or getter). Dates via `locale()`, 24-hour clock; Bulgarian gendered forms via `g()` inside the Bulgarian half. Server messages use `tl(lang, bg, en)` with `@Lang()`. Fonts must include Cyrillic. See [architecture](knowledge-base/architecture/overview.md#languages-bulgarian-and-english-2026-12-08).
- Privacy (user, 2026-12-08): the admin console must not track individuals. Usage events are anonymous counts only; never log chats, photos, logins or app data. See [architecture](knowledge-base/architecture/overview.md#privacy-of-usage-data-2026-12-08).
- Design (user feedback, v3): the app must read as a calm, polished productivity app for women, not a learning app. Blossom palette from the user's references is Theme 1.
- Mascot: [src/components/mascot/BeeMascot.tsx](src/components/mascot/BeeMascot.tsx). States: idle, listening, processing, speaking, success, concern, error, sleeping. Skins (Bumble, Petal, Honey) are defined in [src/lib/themes.ts](src/lib/themes.ts).
- App state is a client-side store ([src/lib/store.ts](src/lib/store.ts)) cached in `localStorage` and synced per user to Postgres via [src/lib/auth.ts](src/lib/auth.ts).
- Next 16 `cacheComponents`: layouts must always render `{children}`, and client pages must not read the clock during server render (see [architecture](knowledge-base/architecture/overview.md)).
- Respect `prefers-reduced-motion` in every new animation (`useReducedMotion` from `motion/react`, or the `.motion-safe` CSS guard).
