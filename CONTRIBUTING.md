# Contributing to Scuderia

Thank you for contributing to **Scuderia** — *Different Agents. One Mission. Perfect Coordination.*

## Development Principles

1. **Contract-First:** Update `contracts/schemas/`, `contracts/typescript/`, and `contracts/python/` together, then run `uv run python ../scripts/validate_contracts.py` from `backend/`.
2. **Never Commit Secrets:** Keep credentials in local `.env` / `.env.local` files only. Never place server secrets inside `frontend/`.
3. **No Fake Production Functionality:** Every UI control must wire to real state, real host delegation, or real runtime endpoints.
4. **Windows & POSIX Compatibility:** Ensure scripts, paths, and tests work on Windows PowerShell as well as macOS/Linux.

## Pull Request Checklist

- [ ] Contracts validated (`validate_contracts.py`)
- [ ] Backend checks pass (`ruff check`, `mypy`, `pytest`)
- [ ] Frontend checks pass (`typecheck`, `lint`, `test`, `build`)
- [ ] No secrets, `.env` files, or local SQLite DB files included
- [ ] Clear description of the change and test results
