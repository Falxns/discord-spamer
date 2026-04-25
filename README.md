# Discord control panel

Local-only small web UI (React, TypeScript, Tailwind) with an Express proxy to Discord’s REST API. Use it only in compliance with [Discord’s Terms of Service](https://discord.com/terms) and [Developer Policy](https://discord.com/developers/docs/policy).

## What it does

- **Settings:** Save or clear a Discord **user** token on disk under `.data/` (gitignored). The API never returns the token after save.
- **Interactions:** `GET /guilds/{id}/application-command-index` (with optional `channel_id` query) to discover slash commands and **`version`**, then **`POST /interactions`** to invoke `APPLICATION_COMMAND` (`type: 2`). The server always sets a fresh **`session_id`** (UUID).
- **Message:** `POST /channels/{id}/messages` with plain `content`.
- **Raw GET:** Forward a GET whose path starts with `/guilds/` (for debugging discovery).

Automating a user account may violate Discord’s rules; prefer an official **bot** when possible. The **command index** and **client-style `POST /interactions`** flow mirror the desktop client and **can change without notice**.

## Security

- Token file is **plaintext** on your machine. Anyone with access to your user account or backups can read `.data/discord-user-token`.
- Run **only on localhost**. Do not expose the Express server to the internet without hardening and a clear threat model.

## Setup

```bash
npm install
npm run dev
```

Open **http://localhost:5173**. The API runs on **http://localhost:3001**; Vite proxies `/api` to it.

Copy `.env.example` to `.env` if you want to change `PORT`, `DISCORD_API_VERSION`, or optional bootstrap `DISCORD_USER_TOKEN`.

## Build (optional)

```bash
npm run build
```

Produces `dist-server/` and `dist-client/`; you would run the compiled server and serve static files separately for a local production-style run.
