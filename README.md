# BeeReady

Ready when you are. A voice-first assistant, Pip the bee, that plans your getting-ready time backwards from when you need to leave and keeps you calmly on schedule while you get ready.

## Run it

Needs Node 20+ and Docker.

```bash
npm install                 # frontend
npm run api:install         # NestJS backend (server/)
npm run db:up               # Postgres 17 in Docker (host port 5433)
cp server/.env.example server/.env   # then fill in the values (see below)
npm run api                 # backend on http://localhost:4000/api
npm run dev                 # frontend on http://localhost:3000
```

Open http://localhost:3000, create an account, and go through onboarding. The browser only talks to `/api/*` on port 3000; Next proxies it to the backend (`BACKEND_URL`, default `http://localhost:4000`).

## Keys and secrets

All secrets live in **`server/.env`** (git-ignored). The frontend needs no keys.

| Variable | What it does |
| --- | --- |
| `OPENROUTER_API_KEY` | Lets Pip answer open-ended chat through OpenRouter. `OPENROUTER_MODEL` picks the model (default `anthropic/claude-haiku-5.5`). |
| `ELEVENLABS_API_KEY` | Gives Pip an ElevenLabs voice. `ELEVENLABS_VOICE_ID` / `ELEVENLABS_MODEL_ID` are optional. |
| `JWT_SECRET` | Signs login sessions. Use a long random string. |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | On boot, this account is created (or promoted) as an admin for `/admin`. |
| `DATABASE_URL` | Postgres connection. The default matches `docker-compose.yml`. |

Restart `npm run api` after changing `server/.env`. Without the OpenRouter/ElevenLabs keys everything still works: Pip uses its on-device intent engine and the browser's voice.

## Where things are

- Admin console: http://localhost:3000/admin (sign in as the admin account)
- Backend docs and endpoint list: [server/README.md](server/README.md)
- Project guide and agent rules: [AGENTS.md](AGENTS.md)
- Knowledge base (product, design, architecture, decisions, state): [knowledge-base/index.md](knowledge-base/index.md)
