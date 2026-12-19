# Database Schema & Relationships

PostgreSQL (Neon Lakebase Postgres 18) with `pgcrypto` and `pg_trgm` extensions.

## Connection Strategy

- `DATABASE_URL` (Neon `-pooler`): Used by Next.js API Route Handlers via `pg.Pool` (`apps/web/src/lib/server/db.ts`).
- `DATABASE_URL_UNPOOLED` (direct): Used by `pnpm db:migrate` (`apps/web/scripts/migrate.mjs`) and `pnpm db:seed` (`apps/web/scripts/seed.mjs`).

## Tables

- `users`: Auth accounts (`factory`, `supplier`, `admin`)
- `factories`: Factory organizations (1:1 with `users`)
- `suppliers`: Industrial spare-part suppliers (1:1 with `users`), verification status, reliability score, coordinates
- `parts`: Master spare parts catalog (`part_number`, `normalized_part_number` indexed, `name` GIN trigram indexed)
- `supplier_inventory`: Supplier stock quantities and unit pricing per part
- `part_equivalents`: Verified cross-manufacturer equivalent mappings
- `requests`: Factory procurement requests with status lifecycle and confirmation references
- `supplier_matches`: Ranked matches generated per request (`exact`, `normalized`, `equivalent`, `fuzzy`)
- `supplier_responses`: Supplier availability, quoted price, pickup readiness, remarks
- `supplier_response_tokens`: SHA-256 hashed, expiring response tokens
