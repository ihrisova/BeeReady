# Knowledge Base

Map of maintained project knowledge for BeeReady.

- [Project idea and working rules](../AGENTS.md)
- [Current state and handoff](state.md)
- [Decisions and rationale](decisions.md)
- [Image references and versions](references/index.md)

## Product

- [Product brief](product/brief.md) — the user's requirements, the experiences they map to, and what's out of scope.
- [Smart onboarding](product/onboarding.md) — the adaptive question flow and what it produces.
- [Pitch deck](product/pitch-deck.md) — the standalone animated Bulgarian presentation in `presentation/` and its PowerPoint export.

## Design

- [Themes and mascots (v3)](design/themes.md) — the theme system, Theme 1 "Blossom" (default), Theme 2 "Honeycomb", Pip skins, and how to add more.
- [Design direction — "Honeycomb" (v2)](design/direction.md) — concept, surfaces, Pip's motion model, layouts. Its palette and type now belong to the Honeycomb theme only.

## Architecture

- [Architecture overview](architecture/overview.md) — stack, NestJS backend, routes, auth + sync, scheduling, Pip's brain (OpenRouter fallback), voice, Pinterest, admin, bug reports, env vars.
- [Backend README](../server/README.md) — setup and endpoint list.

## Authoritative sources

- Design tokens: [src/app/globals.css](../src/app/globals.css)
- Domain types: [src/lib/types.ts](../src/lib/types.ts)
- Next.js 16 docs bundled with the install: `node_modules/next/dist/docs/`
