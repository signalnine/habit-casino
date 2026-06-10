# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

- `npm run dev` — runs frontend (Vite) and backend (`nodemon server/index.js`) concurrently. The Vite dev server proxies `/api` to `http://localhost:3001` (see `vite.config.js`), so the frontend always calls relative `/api/...` URLs.
- `npm run build` — Vite production build to `dist/`. **In production the Express server serves this `dist/` itself** (see "Deployment" below), so a build is required for the real app, not just for `preview`.
- `npm run preview` — preview the built frontend (does not start the API server).
- `npm run lint` — ESLint over `**/*.{js,jsx}` (flat config in `eslint.config.js`). The committed code currently has known lint findings (a few `react-refresh`/`react-hooks` errors and an unused-var or two); don't assume a clean baseline.

There is no test runner configured.

## Architecture

Two-tier app: a React 19 SPA in `src/` and an Express API in `server/` backed by SQLite (`better-sqlite3`, synchronous). In dev they run as two processes (Vite + API) and the SPA talks to the API over `/api`; in production a single Express process serves both the API and the built SPA.

### Backend (`server/`)

- `server/db.js` — opens/creates the SQLite DB on import and runs `CREATE TABLE IF NOT EXISTS` for all tables (`users`, `user_stats`, `habits`, `spin_tokens`, `jars`, `tiers`, `categories`, `activity_log`). The DB path is `data_v3.db` under `server/` by default, or under `$DATA_DIR` if that env var is set (production points it at a persistent volume). Older `data.db` / `data_v2.db` files exist from prior schema versions.
- **Idempotent in-place migrations** run at import, right after the `CREATE TABLE` block (plain `ALTER`/`DROP`/`UPDATE` guarded by `PRAGMA table_info` checks). They drop the legacy `inventory` table, drop `habits.reward`, drop `user_stats.spin_tokens`, add `tiers.coin_multiplier` (back-filling from a legacy `coin_payout` column if present), and back-fill a default category for any user missing one. **When you change the schema, add a guarded migration here** — don't assume a fresh DB; production data is migrated forward in place.
- `seedDefaultsForUser(userId)` inserts the user's `user_stats` row plus default habits, jars, tiers (with `coin_multiplier`s), and one "Treats" category. The `user_stats` row is created here, not lazily — handlers `UPDATE` it and assume it exists, so any new user-creation path must seed it.
- `server/index.js` — single-file Express app. Order matters: `/api/auth/register` and `/api/auth/login` are mounted **before** `app.use('/api', authenticateToken)`, so all other `/api/*` routes are JWT-protected. `JWT_SECRET` must be set in the environment (the server fails fast on startup if it's missing) — see `.env.example`. When running `npm run dev`, export it first or prefix the command, e.g. `JWT_SECRET=dev-secret npm run dev`.
- All data is scoped by `req.user.id` — every query filters/inserts with `user_id` from the JWT. New endpoints must follow the same pattern.
- Write endpoints validate their inputs (trim strings, range-check numbers, scope by `user_id`, return `404` when a row isn't the caller's). Match this when adding endpoints. The wheel is **server-authoritative**: `/api/spins/play` rolls the winning slice and tracks the bonus carry (`user_stats.pending_multiplier`) server-side — never trust a client-supplied tier or multiplier (see the "Trust model" note under Game/reward mechanic).

### Deployment

GitHub (`origin/main`) is the source of truth. The live instance runs on the host `capp` (reachable over Tailscale at `https://capp.leo-tiaki.ts.net`, tailnet-only) from `/Users/gabe/habit-casino`, which **is a git checkout tracking `origin/main`** — so what's live is pinned to a commit. (`~/Downloads/habit-casino` is just a dev clone.)

- **Deploy:** `ssh capp /Users/gabe/deploy-habit-casino.sh`. The script (lives outside the working tree) backs up the DB, `git fetch` + `git reset --hard origin/main`, `npm ci`, `npm run build`, then restarts the service. So the whole flow is: push to `origin/main` → run that one command. **`git reset --hard` discards any edits made directly in the deploy dir** — change code via git, not in place.
- **Process:** a launchd agent `com.gabe.habit-casino` (`~/Library/LaunchAgents/com.gabe.habit-casino.plist`, `KeepAlive`+`RunAtLoad`). Env lives in the plist, **not** a `.env` file: `JWT_SECRET`, `DATA_DIR`, `PORT=3001`, `HOST=127.0.0.1`, `NODE_ENV=production`. Manual restart: `launchctl kickstart -k gui/$(id -u)/com.gabe.habit-casino`. Logs: `/Users/gabe/habit-casino-logs/{out,err}.log`.
- **Data lives outside the repo** at `$DATA_DIR=/Users/gabe/habit-casino-data/` (so `git reset --hard` can't touch it); the deploy script drops timestamped `data_v3.db.bak-*` backups there. Schema changes are applied by the idempotent migrations in `db.js` on startup — additive `ALTER`s, safe over existing prod data.
- `server/index.js` serves the built SPA (`express.static(dist)` + the non-`/api` catch-all returning `dist/index.html`), so a `dist/` must exist — the deploy script builds it on-box (capp's `node_modules` includes dev deps, incl. `vite`). It binds `HOST` (`127.0.0.1` in prod) and is fronted by Tailscale Serve proxying `:443` `/` → `127.0.0.1:3001`.

### Game/reward mechanic

Reward is split into **two steps**: completing a habit mints a *token*, and spinning the wheel *converts the token into coins*. ("Coins" in the UI are the `user_stats.paperclips` / `lifetime_paperclips` columns — the legacy colored-paperclip/inventory mechanic is gone.)

1. **Complete a habit** (`POST /api/habits/:id/complete`): inserts one row into the `spin_tokens` table carrying the habit's `base_value` (and `habit_name`). No coins or RNG at this step — completion just produces a spendable token. `spin_tokens` is a **table of individual tokens**, not a counter.
2. **Spin the wheel** (`POST /api/spins/play`, body `{ token_id, category_id }`): the server rolls the winning slice, computes the payout, consumes the token, and credits coins — all in one `db.transaction`:
   - The server picks the landing tier by weighted `probability` (`rollTier`), then `effectiveMultiplier` by `tier_level`: levels 1/2/3 → that tier's `coin_multiplier`; level 4 (**Jackpot**) → the level-3 tier's `coin_multiplier × 2`; level 0 (**Bonus**) → `0`.
   - `payout = round(token.base_value × effectiveMultiplier × carry)`, where `carry` is the server-tracked bonus multiplier (`user_stats.pending_multiplier`, see below).
   - Token row is `DELETE`d, `paperclips`/`lifetime_paperclips` incremented by `payout`, the carry updated, and an `activity_log` row written. The response includes the rolled `tier_id` so the client can animate to it.

   **Redeem without spinning** (`POST /api/spins/redeem` `{ token_id }` for one, `POST /api/spins/redeem_all` for all): cash a token out at the guaranteed **Tier-1 "safe floor"** rate — `round(base_value × tier1.coin_multiplier)` — no RNG, and the bonus carry is left untouched.

**Trust model (important):** the wheel is **server-authoritative**. The server rolls the landing slice and computes the payout; the client only sends `{ token_id, category_id }` and animates to the `tier_id` the server returns. Do **not** reintroduce a client-supplied `tier_id` or `multiplier` — that was the original exploit (a client could name its own winning tier and an arbitrary multiplier to mint unlimited coins). `RewardWheel.jsx` deliberately no longer rolls locally.

**Bonus carry:** landing on a Bonus slice (tier_level 0) pays 0 but multiplies the **server-tracked** `user_stats.pending_multiplier` by 1.3 for the next spin; any non-bonus spin resets it to 1. The client reads it (via `pendingMultiplier` from stats) only to preview/label — it never sends it.

**Categories** are cosmetic labels for the prize: a category supplies `t1_label`/`t2_label`/`t3_label`, mapped to tier_levels 1/2/3 (Jackpot uses `t3_label`). They rename what you won; they don't change payout.

**Jars** (`POST /api/jars/:id/redeem`) spend `paperclips` (coins) equal to `jar.target`. **Tiers** are read-only except `coin_multiplier`, editable via `PUT /api/tiers/:id`. Every coin-affecting action appends to `activity_log` (`event_type`, `summary`, `coin_delta`), surfaced read-only via `GET /api/activity`.

If you change payouts or drop rates, the knobs span: tier `probability` + `coin_multiplier` (DB/seed), the `rollTier`/`effectiveMultiplier` logic in `server/index.js` (and the redeem rate, which reads the Tier-1 multiplier), and the preview math in `RewardWheel.jsx`. Update them together.

### Frontend (`src/`)

- `src/store/HabitContext.jsx` — single source of truth. `HabitProvider` wraps the whole app (in `App.jsx`) and exposes user/auth state, all domain collections (`habits`, `jars`, `tiers`, `categories`, `spinTokens`, `activity`), the `paperclips`/`lifetimePaperclips` coin counters, and every mutation. **Add new API-backed state here** — components consume via `useHabits()`, not `fetch` directly. Note `spinTokens` is an **array of token rows**; the spendable count is `spinTokens.length`.
- `authFetch` injects the `Authorization: Bearer <token>` header and force-logs-out on 401/403. Token + username persist in `localStorage` and rehydrate on mount; a `useEffect` on `token` triggers `fetchData()` (parallel `Promise.all` over stats/habits/jars/tiers/categories/spin_tokens/activity).
- Mutation handlers update context state from the server response (e.g. `playSpin`/`redeemJar` read `data.stats`/`data.tokens` and set state, then call `fetchActivity()`) — preserve this so the UI reflects authoritative server state without a full refetch.
- `src/App.jsx` is the shell: bottom-tab navigation between **Habits / Casino (RewardWheel) / Jars / History**, with a Settings overlay. If `user` is null it renders `<Auth />` instead of tabs. Settings manages habits (name + `base_value`), tier `coin_multiplier`s, and categories.

### Styling

Styling is mostly inline `style={{}}` props plus CSS custom properties (`--bg-secondary`, `--accent-neon-pink`, `--accent-neon-blue`, `--accent-gold`, `--text-muted`, `--border-color`, etc.) and utility classes (`btn`, `btn-primary`, `btn-gold`, `glass-panel`, `text-gradient`) defined in `src/index.css`. Reuse the existing tokens/classes rather than introducing a CSS framework.
