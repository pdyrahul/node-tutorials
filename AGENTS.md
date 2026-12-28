# AGENTS.md

Express 5 + TypeScript REST API for managing tasks, backed by MongoDB via Mongoose. ESM (`"type": "module"`), strict TS.
Entrypoint `server.ts` (fixed port `8080`) connects to MongoDB, then imports `src/app.ts`, which mounts the task module at `/api/tasks`.

## Commands

- `npm run dev` — run via `tsx watch --env-file=.env server.ts`, no build needed; requires `.env` with `MONGODB_URI`.
- `npx tsc --noEmit` — typecheck `server.ts` and `src/**/*.ts`; `tests/` is excluded from `tsconfig.json`.
- `npm run build` — compile to `dist/`; `npm start` runs `node --env-file=.env dist/server.js` (requires build first).
- `npm test` — runs only `tests/tasks.test.ts` with Node's built-in test runner via `--import tsx`; uses `mongodb-memory-server`, so no `.env` or local MongoDB is needed. Add new test files to the script.
- `node --import tsx --test --test-name-pattern="<name>" tests/tasks.test.ts` — run tests matching a name.
- No lint or formatter script is configured.
- Use npm (`package-lock.json` is the only lockfile). `package.json` currently has an uncommitted `packageManager: pnpm` field; don't switch package managers or lockfiles unless asked.

## Structure and conventions

- Task layers: `routes.ts` → `controller.ts` (validation + `{ success, data?, message? }` responses) → `repository.ts` → `model.ts` (Mongoose `TaskModel` + `CounterModel`). Validation/normalization lives in `validation.ts` and is shared by POST/PATCH. Persistence changes belong in `repository.ts`. `GET /api/tasks` accepts `page` (default `1`) and `limit` (default `20`, max `100`) and returns `pagination` metadata.
- `src/config/db.ts` owns `connectDB`/`disconnectDB` via `MONGODB_URI` (only that env var is read; `MONGODB_USERNAME`/`PASSWORD` are unused). `app.ts` never connects itself so tests can import it before connecting.
- `src/docs/openapi.ts` is the manual OpenAPI 3 spec served at `/openapi.json`; Swagger UI is mounted at `/docs` in `src/app.ts` before the 404 handler. Update the spec whenever routes or request/response shapes change.
- Error handling lives in `src/app.ts`: malformed JSON → 400, unknown routes → JSON 404, and Express 5 forwards async controller/storage failures to the final error handler → generic JSON 500. Keep the 4-argument error handler last and preserve the JSON response shape.
- Relative imports in `src/` and `tests/` use explicit `.ts` extensions; `tsconfig.json` (`module: NodeNext`, `rewriteRelativeImportExtensions`) rewrites `src` imports to `.js` on build. `server.ts` imports `./src/app.js` — keep explicit extensions and don't "normalize" either style.
- `tsconfig.json` uses `rootDir: "."`, so build output mirrors the source tree (`dist/server.js`, `dist/src/...`); tests are not built. `dist/` is gitignored.
- Task IDs are numeric and generated atomically from the `counters` collection (`_id: "tasks"`), with a unique index on `tasks.id`. Deleting tasks does not reuse IDs.
- Tests use `mongodb-memory-server`: `before` starts MongoDB and calls `connectDB`, `beforeEach` clears `tasks` and `counters`, and `after` disconnects/stops it. The first test run downloads the MongoDB binary.
- `.env` is gitignored; `.env.example` is the template. Never commit real credentials.
