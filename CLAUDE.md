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
- Input validation is intentionally thin (most handlers destructure `req.body` directly with minimal guards). Don't mistake the absence of validation for a bug to "fix" unless asked — match the surrounding style.

### Deployment

The live instance runs on the host `capp` (reachable over Tailscale at `https://capp.leo-tiaki.ts.net`, tailnet-only) from `/Users/gabe/habit-casino` — **a plain directory, not a git checkout**, so there is no commit pinning what's live. This repo (`~/Downloads/habit-casino`) is kept in sync *from* that deployed tree, which is treated as canonical. In production:
- `server/index.js` serves the built SPA: `express.static(dist)` plus a catch-all `app.get(/^(?!\/api\/).*/, …)` that returns `dist/index.html` for client-side routes. This block only activates if `dist/` exists, so the SPA must be built.
- The server binds `0.0.0.0` (`HOST` env overrides) and is fronted by Tailscale Serve proxying `/` → `127.0.0.1:3001`.

### Game/reward mechanic

Reward is split into **two steps**: completing a habit mints a *token*, and spinning the wheel *converts the token into coins*. ("Coins" in the UI are the `user_stats.paperclips` / `lifetime_paperclips` columns — the legacy colored-paperclip/inventory mechanic is gone.)

1. **Complete a habit** (`POST /api/habits/:id/complete`): inserts one row into the `spin_tokens` table carrying the habit's `base_value` (and `habit_name`). No coins or RNG at this step — completion just produces a spendable token. `spin_tokens` is a **table of individual tokens**, not a counter.
2. **Spin the wheel** (`POST /api/spins/play`, body `{ token_id, tier_id, category_id, multiplier }`): the server authoritatively recomputes the payout, consumes the token, and credits coins — all in one `db.transaction`:
   - `effectiveMultiplier` by `tier_level`: levels 1/2/3 → that tier's `coin_multiplier`; level 4 (**Jackpot**) → the level-3 tier's `coin_multiplier × 2`; level 0 (**Bonus**) → `0`.
   - `payout = round(token.base_value × effectiveMultiplier × multiplier)`, where `multiplier` is the client-supplied bonus carry (see below).
   - Token row is `DELETE`d, `paperclips`/`lifetime_paperclips` incremented by `payout`, and an `activity_log` row written.

**Trust model (important):** the *client* picks which slice the wheel lands on. `RewardWheel.jsx` rolls `Math.random()` against the tiers' normalized `probability` values, animates to that slice, then calls `playSpin` with the chosen `tier_id`. The server does **not** re-roll — it trusts the supplied `tier_id`/`category_id`/`multiplier` and only recomputes the *coin amount* from the tier's stored `coin_multiplier`. If you need anti-cheat, the roll has to move server-side.

**Bonus carry:** landing on a Bonus slice (tier_level 0) pays 0 but sets a client-side `pendingMultiplier ×= 1.3` for the next spin, passed back as `multiplier`. Any non-bonus spin resets it to 1.

**Categories** are cosmetic labels for the prize: a category supplies `t1_label`/`t2_label`/`t3_label`, mapped to tier_levels 1/2/3 (Jackpot uses `t3_label`). They rename what you won; they don't change payout.

**Jars** (`POST /api/jars/:id/redeem`) spend `paperclips` (coins) equal to `jar.target`. **Tiers** are read-only except `coin_multiplier`, editable via `PUT /api/tiers/:id`. Every coin-affecting action appends to `activity_log` (`event_type`, `summary`, `coin_delta`), surfaced read-only via `GET /api/activity`.

If you change payouts or drop rates, the knobs span: tier `probability` + `coin_multiplier` (DB/seed), the `effectiveMultiplier` logic in `server/index.js`, and the client roll + preview math in `RewardWheel.jsx`. Update them together.

### Frontend (`src/`)

- `src/store/HabitContext.jsx` — single source of truth. `HabitProvider` wraps the whole app (in `App.jsx`) and exposes user/auth state, all domain collections (`habits`, `jars`, `tiers`, `categories`, `spinTokens`, `activity`), the `paperclips`/`lifetimePaperclips` coin counters, and every mutation. **Add new API-backed state here** — components consume via `useHabits()`, not `fetch` directly. Note `spinTokens` is an **array of token rows**; the spendable count is `spinTokens.length`.
- `authFetch` injects the `Authorization: Bearer <token>` header and force-logs-out on 401/403. Token + username persist in `localStorage` and rehydrate on mount; a `useEffect` on `token` triggers `fetchData()` (parallel `Promise.all` over stats/habits/jars/tiers/categories/spin_tokens/activity).
- Mutation handlers update context state from the server response (e.g. `playSpin`/`redeemJar` read `data.stats`/`data.tokens` and set state, then call `fetchActivity()`) — preserve this so the UI reflects authoritative server state without a full refetch.
- `src/App.jsx` is the shell: bottom-tab navigation between **Habits / Casino (RewardWheel) / Jars / History**, with a Settings overlay. If `user` is null it renders `<Auth />` instead of tabs. Settings manages habits (name + `base_value`), tier `coin_multiplier`s, and categories.

### Styling

Styling is mostly inline `style={{}}` props plus CSS custom properties (`--bg-secondary`, `--accent-neon-pink`, `--accent-neon-blue`, `--accent-gold`, `--text-muted`, `--border-color`, etc.) and utility classes (`btn`, `btn-primary`, `btn-gold`, `glass-panel`, `text-gradient`) defined in `src/index.css`. Reuse the existing tokens/classes rather than introducing a CSS framework.
