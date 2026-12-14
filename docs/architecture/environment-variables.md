# Environment Variable Conventions

Scuderia strictly isolates browser-safe configuration from backend runtime secrets.

## Naming Prefixes

| Prefix | Scope | File Location | Security Rule |
| :--- | :--- | :--- | :--- |
| `NEXT_PUBLIC_` | Frontend browser bundle | `frontend/.env.local` | Public configuration ONLY (URLs, feature toggles, default UI mode). Never place keys, tokens, or DSNs here. |
| `SCUDERIA_` | Backend runtime | `backend/.env` | Server-only runtime settings, DB URLs, signing keys, encryption keys, rate limits. |

## Required Templates

- Root reference: `.env.example`
- Frontend template: `frontend/.env.example`
- Backend template: `backend/.env.example`

Local `.env` and `.env.local` files are permanently excluded in `.gitignore`. Only `*.env.example` templates are committed to Git.

## External Agent Credentials

- Agents registered in the registry store a `credential_ref` alias (e.g., `vault://research-agent` or `env://RESEARCH_AGENT_TOKEN`), never raw API keys inside workflow records or frontend responses.
- Backend secrets stored in the database are encrypted at rest using `SCUDERIA_CREDENTIALS_KEY`.
