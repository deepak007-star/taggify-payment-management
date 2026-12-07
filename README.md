# Taggify Payment Management System

Internal tool for managing agencies, social media pages, fixed-value campaigns and incoming payments. Behaviour follows `Taggify_Payment_Management_System_PRD_v1.3.docx`; look and flows follow `DESIGN.md`.

## Stack

- `apps/web` — Next.js (App Router), Tailwind CSS, shadcn/ui, MUI X Data Grid (Community) for desktop tables
- `apps/api` — Express on Node.js, Drizzle ORM, PostgreSQL
- `packages/shared` — Zod schemas, permission keys, money and date helpers used by both apps

## First-time setup

Requirements: Node 22+, pnpm, Docker Desktop.

```bash
pnpm install
cp .env.example .env        # already present in this checkout; edit SEED_ADMIN_* if you like
pnpm db:up                  # Postgres 17 in Docker on port 5436
pnpm db:migrate             # create tables and sequences
pnpm db:seed                # create the first Super Admin from SEED_ADMIN_EMAIL / SEED_ADMIN_PASSWORD
```

## Demo data (optional)

```bash
pnpm db:demo          # 8 agencies, 6 pages, ~60 campaigns and ~45 payments over the last nine months
pnpm db:demo:wipe     # removes all business data, keeps users
```

`db:demo` refuses to run while campaigns exist; wipe first, or pass `-- --force` to add on top.

## Running

```bash
pnpm dev:api                # http://localhost:4100
pnpm dev:web                # http://localhost:3000  (proxies /api/* to the API)
```

`pnpm dev:*` is for changing code: it compiles each screen the first time you open it, so first
clicks are slow. To just use the app at full speed, build once and run the production version:

```bash
pnpm app                    # builds the web app, then starts web (3000) and API (4100)
```

Sign in at http://localhost:3000/login with the seeded Super Admin (see `.env`).

## Checks

```bash
pnpm typecheck
pnpm lint
pnpm test                   # API integration tests against the taggify_test database in Docker
pnpm build
```

## Where things live

| Concern | Path |
|---|---|
| Permission keys, presets | `packages/shared/src/permissions.ts` |
| Request/response schemas | `packages/shared/src/schemas/*.ts` |
| Database schema | `apps/api/src/db/schema.ts` (migrations in `apps/api/src/db/migrations`) |
| Derived balances and status SQL | `apps/api/src/lib/balances.ts` |
| Allocation rules (PRD 9.4) | `apps/api/src/modules/allocations/service.ts` |
| Dashboard figures | `apps/api/src/modules/summary/dashboard.ts` |
| Reports and exporters | `apps/api/src/modules/reports/` |
| Attachments (uploads) | `apps/api/src/modules/attachments/routes.ts` |
| Audit writes | `apps/api/src/lib/audit.ts` |
| Theme tokens | `apps/web/src/app/globals.css`, `apps/web/src/lib/mui-theme.ts` |
| App shell and navigation | `apps/web/src/components/shell/` |
| Screens | `apps/web/src/app/(app)/` with forms in `apps/web/src/features/` |

## Agencies and pages

Every page belongs to exactly one agency (`pages.agency_id`). A campaign can only use a page of its own agency; the API rejects anything else (`page_agency_mismatch`) and the campaign form lists only the chosen agency's pages. A page that already has campaigns cannot move to another agency.

A campaign can run on several of its agency's pages (`campaign_pages`) for one agreed amount; `campaigns.page_id` holds the first. Filtering by page finds every campaign that uses it, at full value. Page-wise figures (page screen, page chart, Page-wise report) give each page an equal share of a shared campaign, so page totals add up to the campaign totals. Merging an agency moves its pages along with its campaigns and payments.

## Backup and restore

```bash
pnpm db:backup                                  # writes backups/taggify_<timestamp>.dump
pnpm db:restore backups/taggify_<timestamp>.dump  # replaces the database after a typed confirmation
```

Payment proof files live outside the database in `apps/api/uploads` (or `UPLOAD_DIR`); back that folder up alongside the dump. Both are git-ignored.

## Deploying on Render

Render's free web services spin down after 15 minutes without visitors. The API prevents this by calling its own public `/api/health` every 10 minutes (`apps/api/src/lib/keep-alive.ts`). It finds its address from `RENDER_EXTERNAL_URL`, which Render sets, so no setup is needed for the API alone.

- `KEEP_ALIVE_URLS` — comma-separated URLs to ping instead. If the web app is a second Render service, set this on the API to `https://<web-service>.onrender.com/api/health`: the request wakes the web app, which forwards it to the API, so both stay awake.
- `KEEP_ALIVE_MINUTES` — interval, 1 to 14 (default 10).

The free plan includes 750 instance hours a month, enough for one service awake all month but not two. The ping only runs while the API process is up; it cannot wake a service that has been suspended.

## Scope

All six PRD phases: authentication, users and permissions, agencies (with merge), pages, campaigns, payments and allocation, the filtered dashboard, the seven reports with Excel/PDF/CSV export, payment proof attachments, the audit log, and settings.
