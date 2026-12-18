# Shiftly backend

The backend uses Node.js, TypeScript, and Fastify.
It uses Neon/PostgreSQL when `DATABASE_URL` is set, and embedded SQLite for local fallback development.

## Local setup

1. Install Node.js 22.18 or newer.
2. From this directory, copy `.env.example` to `.env` and optionally change `DATA_DIR`.
3. Install dependencies with `npm install`.
4. Start the API with `npm run dev`.

The liveness endpoint is `GET /health`. The readiness endpoint is `GET /ready` and returns `503` if PostgreSQL is unavailable.

Run `npm test`, `npm run typecheck`, and `npm run build` to validate the backend.
