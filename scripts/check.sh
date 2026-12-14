#!/usr/bin/env bash
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

echo "==> Validate canonical contracts & JSON Schemas"
(cd "$REPO_ROOT/backend" && uv run python "$REPO_ROOT/scripts/validate_contracts.py")

echo "==> Backend lint (ruff check)"
(cd "$REPO_ROOT/backend" && uv run ruff check app tests ../contracts/python)

echo "==> Backend typecheck (mypy)"
(cd "$REPO_ROOT/backend" && uv run mypy ../contracts/python/scuderia_contracts)
if [[ -f "$REPO_ROOT/backend/app/__init__.py" ]]; then
  (cd "$REPO_ROOT/backend" && uv run mypy app)
fi

echo "==> Frontend typecheck (tsc --noEmit)"
(cd "$REPO_ROOT/frontend" && npm run typecheck)

echo "==> Frontend lint (eslint)"
(cd "$REPO_ROOT/frontend" && npm run lint)

echo "All Scuderia foundation & quality checks passed."
