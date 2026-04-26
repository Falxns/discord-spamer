# Discord control panel

Local-only small web UI (React, TypeScript, Tailwind) with an Express proxy to Discord’s REST API. Use it only in compliance with [Discord’s Terms of Service](https://discord.com/terms) and [Developer Policy](https://discord.com/developers/docs/policy).

## What it does

- **Settings:** Save or clear a Discord **user** token on disk under `.data/` (gitignored). The API never returns the token after save.
- **Interactions:** `GET /guilds/{id}/application-command-index` (with optional `channel_id` query) to discover slash commands and **`version`**, then **`POST /interactions`** to invoke `APPLICATION_COMMAND` (`type: 2`). The server always sets a fresh **`session_id`** (UUID). If Discord returns an outdated-command **`version`** error, the server can **re-fetch the command index**, bump **`data.version`**, and **retry once**.
- **Message:** `POST /channels/{id}/messages` with plain `content`.
- **Scheduler:** Define **repeating schedules** (interval in minutes or hours) that call the same APIs: either a stored **slash interaction** body or a **message** (`channelId` + `content`). Jobs are persisted in **`.data/schedules.json`** (gitignored), run by **in-process timers** while the server is up, and can be **paused, edited, or deleted** from the UI. You can **import** a draft from Interactions or Message into a new schedule.
- **Raw GET:** Forward a GET whose path starts with `/guilds/` (for debugging discovery).

Automating a user account may violate Discord’s rules; prefer an official **bot** when possible. The **command index** and **client-style `POST /interactions`** flow mirror the desktop client and **can change without notice**. Scheduled jobs use the same flows, so they are only as reliable as your token, network, and Discord’s API while the dev server is running.

## Security

- Token file is **plaintext** on your machine. Anyone with access to your user account or backups can read `.data/discord-user-token`.
- Run **only on localhost**. Do not expose the Express server to the internet without hardening and a clear threat model.

## Setup

### Prerequisites

- **[Node.js](https://nodejs.org/)** (current **LTS** is fine). The installer includes **npm**, which you use to install dependencies and run scripts.
- **Git** (optional): to `git clone` this repo. You can also download a ZIP and unpack it.

### Install dependencies

From the project root (the folder that contains `package.json`):

**macOS, Linux, or Windows (PowerShell, Command Prompt, or Git Bash):**

```bash
npm install
```

That downloads packages into `node_modules/`. You only need to run it again after pulling dependency changes or deleting `node_modules`.

### Run the app (development)

```bash
npm run dev
```

This starts the **Express API** and the **Vite** dev client together (see `package.json` scripts).

Then open **http://localhost:5173** in your browser. The API listens on **http://localhost:3001**; Vite proxies `/api` to it.

### Windows notes

- Use **PowerShell** or **cmd** from the folder where you cloned or extracted the project (e.g. `cd C:\path\to\discord-spamer`). The same `npm` commands apply as on macOS/Linux.
- If `npm` is not recognized, reopen the terminal after installing Node.js, or confirm Node is on your `PATH` (Windows: *Settings → System → About → Advanced system settings → Environment Variables*).

### Environment (optional)

Copy `.env.example` to `.env` if you want to change `PORT`, `DISCORD_API_VERSION`, `CLIENT_ORIGIN`, or optional bootstrap `DISCORD_USER_TOKEN`.

## Build (optional)

```bash
npm run build
```

Produces `dist-server/` and `dist-client/`; you would run the compiled server and serve static files separately for a local production-style run.
