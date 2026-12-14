#!/usr/bin/env bash
set -euo pipefail

MODE="${1:-hybrid}"
REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
BACKEND_PID=""

cleanup() {
  if [[ -n "$BACKEND_PID" ]] && kill -0 "$BACKEND_PID" 2>/dev/null; then
    kill "$BACKEND_PID" || true
  fi
}
trap cleanup EXIT

echo "Starting Scuderia in '$MODE' execution mode..."

if [[ "$MODE" != "host" ]]; then
  if ! command -v uv >/dev/null 2>&1; then
    echo "Error: uv is required to start the backend runtime (or pass 'host')." >&2
    exit 1
  fi
  (
    cd "$REPO_ROOT/backend"
    uv run uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
  ) &
  BACKEND_PID=$!
fi

cd "$REPO_ROOT/frontend"
npm run dev
