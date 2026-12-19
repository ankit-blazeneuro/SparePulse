# Architecture Overview

## Monorepo Layout

- `apps/web` — Next.js App Router full-stack application (UI + `/api/v1/*` Route Handlers in TypeScript, Tailwind CSS, shadcn/ui, TanStack Query, React Hook Form + Zod, `pg`, `bcryptjs`)
- `apps/web/db/migrations` — PostgreSQL schema migrations
- `packages/shared` — Shared domain types and constants
- `docs/` — Architecture, database, and REST API documentation

## Core Procurement Flow

1. **Factory Request** (`POST /api/v1/requests`): Validates input, persists request in Neon PostgreSQL, invokes the Matching Engine (`apps/web/src/lib/server/matching.ts`) synchronously inside the transaction, persists ranked `supplier_matches`, and returns the request with matches.
2. **Matching Engine** (`apps/web/src/lib/server/matching.ts`):
   - Tier 1: Exact `part_number` match (`score = 1.00`)
   - Tier 2: Normalized `normalized_part_number` match (`score = 0.92`)
   - Tier 3: Verified `part_equivalents` match (`score = 0.85`)
   - Tier 4: Fuzzy `pg_trgm` / lexical similarity on `parts.name` (`score <= 0.70`, flagged as `isFuzzyWarning = true`)
   - Ranks by match tier, stock coverage, Haversine distance (with road-factor estimate), and supplier reliability.
3. **Supplier Notification** (Phase 2): Generates SHA-256-hashed, expiring single-use tokens in `supplier_response_tokens` and returns pre-encoded `https://wa.me/...` links.
4. **Supplier Response** (Phase 3): Public token-validated page (`/respond/[token]`) submits `HAVE IT` / `DON'T HAVE IT` directly to PostgreSQL.
5. **Live Dashboard & Confirmation** (Phase 4): TanStack Query polls every 4s; factory confirms one valid response inside an atomic DB transaction.
