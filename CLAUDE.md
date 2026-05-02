# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

- `npm run dev` — runs frontend (Vite) and backend (`nodemon server/index.js`) concurrently. The Vite dev server proxies `/api` to `http://localhost:3001` (see `vite.config.js`), so the frontend always calls relative `/api/...` URLs.
- `npm run build` — Vite production build to `dist/`.
- `npm run preview` — preview the built frontend (does not start the API server).
- `npm run lint` — ESLint over `**/*.{js,jsx}` (flat config in `eslint.config.js`).

There is no test runner configured.

## Architecture

Two-tier app: a React 19 SPA in `src/` and an Express API in `server/` backed by SQLite (`better-sqlite3`, synchronous). They are decoupled processes — the frontend never imports server code; it only talks over `/api`.

### Backend (`server/`)

- `server/db.js` — opens/creates `server/data_v3.db` on import and runs `CREATE TABLE IF NOT EXISTS` for all tables (`users`, `user_stats`, `inventory`, `habits`, `jars`, `tiers`). Older `data.db` / `data_v2.db` files exist from prior schema versions; the active DB is `data_v3.db`. Exports `seedDefaultsForUser(userId)` which inserts default habits, jars, and reward tiers for a newly registered user.
- `server/index.js` — single-file Express app. Order matters: `/api/auth/register` and `/api/auth/login` are mounted **before** `app.use('/api', authenticateToken)`, so all other `/api/*` routes are JWT-protected. `JWT_SECRET` must be set in the environment (the server fails fast on startup if it's missing) — see `.env.example`. When running `npm run dev`, export it first or prefix the command, e.g. `JWT_SECRET=dev-secret npm run dev`.
- All data is scoped by `req.user.id` — every query filters/inserts with `user_id` from the JWT. New endpoints must follow the same pattern.

### Game/reward mechanic

The "casino" rules are encoded server-side in `POST /api/habits/:id/complete`:
- Awards `habit.reward` spin tokens **and** `habit.reward` paperclips of random color from `PAPERCLIP_COLORS` (Red/Blue/Green/Yellow/Purple), each with a 2% chance of being upgraded to `Golden`.
- Paperclips accumulate per `(user_id, color)` via `INSERT ... ON CONFLICT DO UPDATE`.
- Spin tokens are spent via `POST /api/spins/spend`; colored paperclips are spent via `POST /api/inventory/spend`.

`src/components/RewardWheel.jsx` consumes inventory to unlock higher reward tiers: 2 of any non-Golden color → Tier 2; 3 of any non-Golden color, **or** 1 Golden → Tier 3. If you change drop rates or unlock costs, update both server (`PAPERCLIP_COLORS`, completion handler) and the wheel component.

### Frontend (`src/`)

- `src/store/HabitContext.jsx` — single source of truth. `HabitProvider` wraps the whole app (in `App.jsx`) and exposes user/auth state, all domain collections (`habits`, `jars`, `tiers`, `inventory`), counters (`paperclips`, `lifetimePaperclips`, `spinTokens`), and every mutation. **Add new API-backed state here** — components should consume via `useHabits()`, not call `fetch` directly.
- `authFetch` inside the provider injects the `Authorization: Bearer <token>` header and force-logs-out on 401/403. Token + username are persisted in `localStorage` and rehydrated on mount; a `useEffect` on `token` triggers `fetchData()` (parallel `Promise.all` over stats/habits/jars/tiers/inventory).
- Mutation handlers in the context return updated state directly from the server response (e.g. `completeHabit` reads `data.stats` / `data.inventory` and updates context state) — preserve this pattern so the UI reflects authoritative server state without a refetch.
- `src/App.jsx` handles the top-level shell: bottom-tab navigation between Habits / Casino (RewardWheel) / Jars, with a Settings overlay. If `user` is null it renders `<Auth />` instead of tabs.

### Styling

Styling is mostly inline `style={{}}` props plus CSS custom properties (`--bg-secondary`, `--accent-neon-pink`, `--accent-neon-blue`, `--accent-gold`, `--text-muted`, `--border-color`, etc.) and utility classes (`btn`, `btn-primary`, `glass-panel`, `text-gradient`) defined in `src/index.css`. Reuse the existing tokens/classes rather than introducing a CSS framework.
