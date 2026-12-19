#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
RUN_MIGRATE=false
RUN_SEED=false

usage() {
  cat <<EOF
Usage: $(basename "$0") [OPTIONS]

Start the SparePulse Next.js application (frontend + API Route Handlers).

Options:
  --migrate    Run database migrations before starting the server
  --seed       Seed sample data before starting the server
  -h, --help   Show this help message
EOF
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --migrate)
      RUN_MIGRATE=true
      shift
      ;;
    --seed)
      RUN_SEED=true
      shift
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      echo "Unknown option: $1" >&2
      usage >&2
      exit 1
      ;;
  esac
done

# Load root environment files if present
set -a
[[ -f "$ROOT_DIR/.env" ]] && source "$ROOT_DIR/.env"
[[ -f "$ROOT_DIR/.env.local" ]] && source "$ROOT_DIR/.env.local"
set +a

export PUBLIC_APP_URL="${PUBLIC_APP_URL:-http://localhost:3000}"

if [[ -z "${DATABASE_URL:-}" ]]; then
  echo "Error: DATABASE_URL is not set. Copy .env.example to .env.local and configure it." >&2
  exit 1
fi

if ! command -v pnpm >/dev/null 2>&1; then
  echo "Error: 'pnpm' is required but was not found in PATH." >&2
  exit 1
fi

if [[ ! -d "$ROOT_DIR/node_modules" ]]; then
  echo "Installing Node dependencies..."
  (cd "$ROOT_DIR" && pnpm install)
fi

if [[ "$RUN_MIGRATE" == true ]]; then
  echo "Running database migrations..."
  (cd "$ROOT_DIR" && pnpm db:migrate)
fi

if [[ "$RUN_SEED" == true ]]; then
  echo "Seeding database..."
  (cd "$ROOT_DIR" && pnpm db:seed)
fi

if [[ -f "$ROOT_DIR/apps/web/.next/BUILD_ID" ]]; then
  echo "Cleaning production .next build artifacts before starting dev server..."
  rm -rf "$ROOT_DIR/apps/web/.next"
fi

echo "Starting SparePulse Next.js app on http://localhost:3000..."
cd "$ROOT_DIR"
exec pnpm dev:web
