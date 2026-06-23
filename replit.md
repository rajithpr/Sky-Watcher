# OverFlight

A personal air traffic radar that tracks aircraft flying over your home using real-time OpenSky Network data, stores flight history in a persistent database, and provides analytics.

## Run & Operate

- `pnpm --filter @workspace/api-server run dev` — run the API server (port 5000)
- `pnpm --filter @workspace/flight-tracker run dev` — run the frontend (port 20493)
- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from the OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)
- Required env: `DATABASE_URL` — Postgres connection string

## Stack

- pnpm workspaces, Node.js 24, TypeScript 5.9
- API: Express 5
- DB: PostgreSQL + Drizzle ORM
- Validation: Zod (`zod/v4`), `drizzle-zod`
- API codegen: Orval (from OpenAPI spec)
- Frontend: React 19 + Vite + Tailwind CSS
- Map: react-leaflet v5 + Leaflet (dark CARTO tile layer)
- Charts: Recharts
- Flight data: OpenSky Network public REST API (no auth required)
- Build: esbuild (CJS bundle)

## Where things live

- `lib/api-spec/openapi.yaml` — source of truth for all API contracts
- `lib/db/src/schema/flights.ts` — DB schema: `tracked_flights`, `home_location`
- `artifacts/api-server/src/routes/` — Express route handlers (flights, location, analytics)
- `artifacts/flight-tracker/src/pages/` — React pages (LiveMap, FlightHistory, Analytics, Settings)

## Architecture decisions

- OpenSky Network is proxied through the backend API (`/api/flights/nearby`) to avoid CORS issues and allow rate-limit management
- Flights are deduplicated on record: if the same ICAO24 was seen within 5 minutes, only `last_seen` is updated
- The home location is a single-row table (singleton pattern) — only one home location supported
- Altitude displayed in feet (×3.28084), speed in knots (×1.94384) — conversion done on the frontend
- react-leaflet v5 is required (v4 does not support React 19)

## Product

- Live Map: real-time radar showing aircraft within a configurable radius of home
- Flight History: searchable, filterable, paginated log of all detected aircraft with CSV export
- Analytics: charts for top airlines, aircraft types, busiest hours, daily trends
- Settings: save home location, configure tracking radius, GPS auto-detect

## User preferences

_Populate as you build — explicit user instructions worth remembering across sessions._

## Gotchas

- Always run `pnpm run typecheck:libs` before leaf artifact typechecks when DB/lib schema changes
- OpenSky Network has rate limits (~10 req/min for anonymous users); the frontend polls every 15s
- react-leaflet v5 has different API than v4 — do not downgrade
- After each OpenAPI spec change, re-run codegen before using the updated types

## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
