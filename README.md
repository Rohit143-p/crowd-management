# Crowd Management System

A responsive full-stack **Crowd Management System** built with **Angular 22**, **Chart.js**, **Drizzle ORM**, **Netlify Functions**, and **PostgreSQL** for real-time venue occupancy monitoring, footfall and dwell analytics, demographic breakdowns, visitor entry/exit tracking, and alert persistence.

## Live Demo

- **Live URL**: https://kloudspot-crowd-management-448o.netlify.app
- **Seeded Operator Account**: `operator@kloudspot.com` / `password123` (or click **Use Seeded DB Account** on `/login`)
- **Offline Demo Mode**: Click **Preview with Interactive Demo Data** on `/login` to explore simulated telemetry without a database connection.

## Key Features

- **Authentication & Route Protection (`/login`)**
  - Authenticates against `POST /api/auth/login` backed by `app_users` (`scrypt` password verification + HMAC-SHA256 Bearer tokens via `authInterceptor` and `authGuard`).
- **Overview Dashboard (`/dashboard`)**
  - **KPI Cards**: Live Occupancy, Footfall, and Average Dwell Time with period-over-period comparisons (`POST /api/analytics/occupancy`, `/api/analytics/footfall`, `/api/analytics/dwell`).
  - **Charts**: Interactive Occupancy Timeline area chart and Demographics Timeline + Gender Breakdown donut chart (`POST /api/analytics/demographics`).
  - **Live Zone & Alert Sync**: Zone-level occupancy and recent movement alerts synced with Postgres (`GET /api/alerts`).
- **Crowd Entries (`/entries`)**
  - Paginated, searchable, filterable visit-level audit table (`POST /api/analytics/entry-exit`).
  - **Record Check-In (`POST /api/entries`)**: Stores a new visitor entry, increments zone occupancy, and logs a movement alert.
  - **Mark Exit (`PATCH /api/entries/:id/exit`)**: Records exit time, computes dwell duration, decrements zone occupancy, and logs an exit alert.

## Architecture & Database

- **Schema**: [`db/schema.ts`](db/schema.ts) (`sites`, `site_zones`, `crowd_entries`, `occupancy_snapshots`, `crowd_alerts`, `app_users`)
- **Database Client**: [`db/index.ts`](db/index.ts) (`drizzle-orm/node-postgres` + `pg`, reads `DATABASE_URL` or `NETLIFY_DB_URL`)
- **Auto-Bootstrap**: [`db/bootstrap.ts`](db/bootstrap.ts) automatically creates tables and seeds initial sites, zones, snapshots, entries, alerts, and the operator account on first request if the database is empty.
- **Migrations**: [`netlify/database/migrations/`](netlify/database/migrations/) + [`drizzle.config.ts`](drizzle.config.ts)
- **Serverless API (`netlify/functions/`)**:
  - `POST /api/auth/login`
  - `GET /api/sites`
  - `POST /api/analytics/dwell`, `/api/analytics/footfall`, `/api/analytics/occupancy`, `/api/analytics/demographics`, `/api/analytics/entry-exit`
  - `POST /api/entries`, `PATCH /api/entries/:id/exit`
  - `GET | PATCH | DELETE /api/alerts`

## Local Development

```bash
npm install

# Set a Postgres connection string (Neon, Supabase, or local Postgres)
set DATABASE_URL=postgresql://...

# Run Angular + Netlify Functions together
npx netlify dev
```

### Build, Typecheck & Test

```bash
npm run build
npx ng test --watch=false
```

## Deploying to Netlify Free + Free Postgres (Neon / Supabase)

1. Create a free Postgres database on [Neon](https://neon.tech) or [Supabase](https://supabase.com) and copy its connection string (`DATABASE_URL`).
2. In Netlify **Project configuration → Environment variables**, set:
   - `DATABASE_URL` = your Postgres connection string (Scopes: **All scopes**)
   - `AUTH_SECRET` = any random secret string
3. Deploy from the repository root so both `dist/crowd-management-system/browser` and `netlify/functions/` are published:
   ```bash
   npm run build
   netlify deploy --prod
   ```
