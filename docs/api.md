# REST API Contract (`/api/v1`)

## Health
- `GET /healthz` — Lightweight liveness check
- `GET /api/v1/health` — Database-backed readiness check

## Phase 1 (Milestone 1)
- `GET /api/v1/factories` — List sample/registered factories (for request context before Phase 2 auth lock-down)
- `GET /api/v1/parts/search?q=` — Search catalog parts by part number or name
- `POST /api/v1/requests` — Create a procurement request, run matching engine, persist & return ranked matches
- `GET /api/v1/requests` — List procurement requests
- `GET /api/v1/requests/{id}` — Fetch request details and ranked matches

## Phase 2–5 Endpoints
- Auth: `POST /api/v1/auth/register`, `POST /api/v1/auth/login`, `POST /api/v1/auth/logout`, `GET /api/v1/auth/me`
- WhatsApp & Response: `POST /api/v1/requests/{id}/matches/{supplierId}/whatsapp-link`, `GET /api/v1/public/respond/{token}`, `POST /api/v1/public/respond/{token}`
- Confirmation: `POST /api/v1/requests/{id}/confirm`, `POST /api/v1/requests/{id}/cancel`
- Supplier Portal: `GET/PUT /api/v1/supplier/profile`, `GET/POST/PATCH/DELETE /api/v1/supplier/inventory`, `GET /api/v1/supplier/requests`
- Admin: `GET /api/v1/admin/stats`, `GET/PATCH /api/v1/admin/factories`, `GET/PATCH /api/v1/admin/suppliers`, `GET /api/v1/admin/requests`
