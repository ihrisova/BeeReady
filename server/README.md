# BeeReady API

NestJS 11 + TypeORM + Postgres 17 backend for BeeReady. Everything is served under `/api`.
The Next.js frontend (port 3000) proxies `/api/*` to this server, so the browser sees one origin.

## Setup

```bash
# 1. Start Postgres (from the repo root). Host port 5433 avoids clashing with a local Postgres.
docker compose up -d db

# 2. Configure and install (from server/)
cp .env.example .env        # then set JWT_SECRET and, optionally, ADMIN_* and API keys
npm install

# 3. Run
npm run start:dev           # watch mode, http://localhost:4000/api
# or
npm run build && npm run start:prod
```

Check it is up: `curl http://localhost:4000/api/health` returns `{"ok":true,"db":true}`.

The schema is created automatically with TypeORM `synchronize` whenever `NODE_ENV` is not
`production`. **TODO:** add TypeORM migrations before any production deployment (synchronize is
disabled in production, so the schema will not be created there).

On boot the server:

- upserts the admin user from `ADMIN_EMAIL` / `ADMIN_PASSWORD` (creates it, or promotes an
  existing account to admin; an existing password is never overwritten).

## Settings vs secrets

Non-secret AI/voice settings live in the `app_settings` table (key → jsonb) and are editable by
admins via `/admin/settings`: `openrouter.model`, `elevenlabs.voice`, `elevenlabs.model`,
`elevenlabs.tuning`. Defaults come from the env vars below. Reads are cached for 30 s, so a change
made directly in the database can take up to 30 s to apply. API keys are env-only and never
returned by any endpoint (only whether they are set).

## Environment variables

| Variable | Purpose |
| --- | --- |
| `PORT` | HTTP port (default 4000) |
| `NODE_ENV` | `production` turns on secure cookies and turns off schema sync |
| `CORS_ORIGIN` | Allowed browser origin, with credentials (default `http://localhost:3000`) |
| `DATABASE_URL` | Postgres connection string |
| `JWT_SECRET` | Secret that signs session tokens |
| `ADMIN_EMAIL` | Optional bootstrap admin email |
| `ADMIN_PASSWORD` | Bootstrap admin password (used only when the account is first created) |
| `ADMIN_NAME` | Bootstrap admin display name |
| `OPENROUTER_API_KEY` | Enables Pip chat, model tests and LLM idea prediction (OpenRouter). Leave empty to disable |
| `OPENROUTER_MODEL` | Default OpenRouter model id until an admin picks one (default `anthropic/claude-haiku-5.5`) |
| `ELEVENLABS_API_KEY` | Enables text-to-speech (ElevenLabs). Leave empty to disable |
| `ELEVENLABS_VOICE_ID` | Default ElevenLabs voice until an admin picks one (default `21m00Tcm4TlvDq8kAjBY`) |
| `ELEVENLABS_MODEL_ID` | Default ElevenLabs model (default `eleven_turbo_v2_5`) |
| `PINTEREST_ACCESS_TOKEN` | Official Pinterest API v5 token for in-app pin search; partner search access is required. Leave empty to disable |

## Auth

Sessions are a JWT in the httpOnly cookie `br_session` (SameSite=Lax, Secure in production, 30
days). Disabled users are rejected with 401 even when their cookie is valid.
Users are returned as `{id, email, name, role, disabled, createdAt, lastSeenAt}`.

## Endpoints

All paths are prefixed with `/api`. "auth" means a valid session cookie is required; "admin" means
the user must have role `admin` (403 otherwise).

| Method | Path | Access | Notes |
| --- | --- | --- | --- |
| GET | `/health` | public | `{ok, db}` |
| POST | `/auth/signup` | public | `{name, email, password>=8}` → 201 `{user}`, sets cookie; 409 if email exists |
| POST | `/auth/login` | public | `{email, password}` → `{user}`; 401 bad credentials, 403 disabled |
| POST | `/auth/logout` | public | 204, clears cookie |
| GET | `/auth/me` | auth | `{user}` |
| GET | `/me/state` | auth | `{data, updatedAt}` (`data` null when nothing saved) |
| PUT | `/me/state` | auth | `{data: object}` → `{updatedAt}`; bodies over 1 MB get 413 |
| POST | `/events` | auth | `{type: routine_started\|routine_finished}` → 204; stored anonymously (no user, no details) |
| POST | `/bugs` | auth | `{title 3-140, description 10-5000, severity?, page?, userAgent?}` → 201 `{bug}`; max 10/hour/user (429) |
| GET | `/bugs/mine` | auth | the user's reports, newest first |
| POST | `/pip/chat` | auth | `{messages:[{role,content}], context?}` → `{text}`; 503 `{configured:false}` without key; 502 upstream failure |
| GET | `/pip/status` | public | `{llm, tts}` |
| POST | `/pip/read-schedule` | auth | `{image: data URL (jpeg/png/webp), today: YYYY-MM-DD, weekday, note?}` → `{summary, blocks[]}`; uses `OPENROUTER_VISION_MODEL`; 20/hour/user |
| POST | `/tts` | public | `{text <=600}` → `audio/mpeg` stream; 204 without key; 502 upstream failure; 60/min/IP (429) |
| GET | `/inspiration/search` | auth | `?q=&limit=24` → `{configured, query, pins:[{id,title,description,imageUrl,width,height,dominantColor,link}], searchUrl, error?}`. Official Pinterest API v5 partner search only; cached 1 h |
| POST | `/inspiration/ideas` | auth | `{kind, label?, occasion?, eventTitle?, minutes?, style?:{makeupStyle?,hairEffort?}, memories?}` → `{queries (0-4), source: llm|rules, relevant}`; cached 1 day |
| GET | `/admin/stats` | admin | user, signup, activity, bug and event aggregates (30-day series zero-filled) |
| GET | `/admin/users` | admin | `?search=&page=&pageSize=&sort=createdAt\|lastSeenAt\|name&order=asc\|desc` → `{items, total, page, pageSize}` |
| GET | `/admin/users/:id` | admin | `{user, stateSummary, recentActivity, bugs}` |
| PATCH | `/admin/users/:id` | admin | `{role?, disabled?, name?}` → `{user}`; cannot demote/disable self (400) |
| DELETE | `/admin/users/:id` | admin | 204; cannot delete self (400) |
| GET | `/admin/bugs` | admin | `?status=&severity=&page=&pageSize=` → `{items (with reporter), total, page, pageSize}` |
| PATCH | `/admin/bugs/:id` | admin | `{status?, adminNote?}` → `{bug}` |
| DELETE | `/admin/bugs/:id` | admin | 204 |
| GET | `/admin/usage` | admin | `?days=30` (7–90) → anonymous daily `started`/`finished` totals |
| GET | `/admin/settings` | admin | `{openrouterModel, elevenlabs:{voice:{voiceId,name,previewUrl}, modelId, tuning}, status:{openrouter, elevenlabs, pinterest}}` |
| PUT | `/admin/settings` | admin | partial `{openrouterModel?, elevenlabs?:{voice?, modelId?, tuning?}}` (tuning values 0..1) → same shape as GET |
| GET | `/admin/ai/models` | admin | `?search=&limit=50` → `{items:[{id,name,contextLength,promptPrice,completionPrice,description,free}], total}` (prices USD per 1M tokens; cached 10 min) |
| POST | `/admin/ai/test` | admin | `{model}` → `{text, ms}`; 503 `{configured:false}`; 502 `{message}` from upstream |
| GET | `/admin/voices` | admin | `?source=mine|library&search=&gender=&accent=&language=&page=0&pageSize=30` → `{items:[{voiceId,name,source,category,description,labels,previewUrl,publicOwnerId,language}], hasMore, limited?}` |
| POST | `/admin/voices/use` | admin | `{voiceId, source, publicOwnerId?, name, previewUrl?}` → settings (library voices are added to the ElevenLabs account first); 503 without key |
| GET | `/admin/voices/models` | admin | `[{modelId, name, description, languages}]` (TTS-capable only); 503 without key |
| POST | `/admin/voices/preview` | admin | `{voiceId?, modelId?, text? <=300}` → `audio/mpeg` using current tuning; 503 without key |

### Notes

- `users.active7d` / `active24h` in `/admin/stats` use `lastSeenAt` (refreshed on login and on
  `/auth/me`, at most once a minute). `routinesByDay` counts finished routines per day (anonymous).
  Day buckets use the database time zone (UTC in the Docker image).
- Without `ELEVENLABS_API_KEY`, ElevenLabs only serves the first 3 shared-library voices and
  rejects search/filters. `/admin/voices?source=library` then filters those 3 locally and returns
  `limited: true`. `source=mine` needs the key (503 otherwise).
- Idea prediction uses the configured OpenRouter model (6 s timeout) and falls back to
  deterministic rules on any failure. Wake, coffee and tidy steps skip the LLM (always irrelevant).
- Rate limits are in-memory and per process; use a shared store if the API is ever scaled out.
