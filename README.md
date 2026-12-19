# SparePulse — Industrial Spare Parts Procurement Platform

Full-stack Next.js App Router application (`apps/web`) with built-in API Route Handlers (`/api/v1/*`), backed by Neon PostgreSQL and Vercel Blob.

## Structure

- `apps/web` — Next.js App Router frontend & API Route Handlers (TypeScript, Tailwind CSS, shadcn/ui, TanStack Query, React Hook Form + Zod, `pg`, `bcryptjs`)
- `apps/web/db/migrations` — SQL migrations for Neon PostgreSQL
- `apps/web/scripts` — Database migration (`migrate.mjs`) and seed (`seed.mjs`) scripts
- `packages/shared` — Shared TypeScript domain types
- `docs/` — Architecture, database schema, and REST API documentation

## Local Development

1. Copy `.env.example` to `.env.local` (or pull branch env with `neon env pull`) and verify `DATABASE_URL` (pooled) and `DATABASE_URL_UNPOOLED` (direct).
2. Install dependencies, run SQL migrations, and seed sample factories, suppliers, parts, equivalents, and inventory:
   ```bash
   pnpm install
   pnpm db:migrate
   pnpm db:seed
   ```
3. Start the Next.js application (frontend + API):
   ```bash
   ./start.sh
   # or: pnpm dev
   ```

## Seeded Demo Accounts (Password: `SparePulseDemo123!`)

- **Factory**: `procurement@bharatforge-chakan.example.com`
- **Supplier**: `sales@sahyadribearings.example.com`
- **Admin**: `admin@sparepulse.io`

## Vercel Deployment

- Root directory `apps/web`, set `DATABASE_URL`, `JWT_SECRET`, `PUBLIC_APP_URL`, and optional `BLOB_READ_WRITE_TOKEN` / `OPENAI_API_KEY`.
