# AGENTS.md

Express 5 + TypeScript REST API for managing tasks, backed by MongoDB via Mongoose. ESM (`"type": "module"`), strict TS.
Entrypoint `server.ts` (fixed port `8080`) connects to MongoDB, then imports `src/app.ts`, which mounts the task module at `/api/tasks` and the auth module at `/api/auth`.

## Commands

- `npm run dev` — run via `tsx watch --env-file=.env server.ts`, no build needed; requires `.env` with `MONGODB_URI` and `JWT_SECRET` (used by login to sign tokens).
- `npx tsc --noEmit` — typecheck `server.ts` and `src/**/*.ts`; `tests/` is excluded from `tsconfig.json`.
- `npm run build` — compile to `dist/`; `npm start` runs `node --env-file=.env dist/server.js` (requires build first).
- `npm test` — runs `tests/tasks.test.ts`, `tests/users.test.ts`, and `tests/auth.test.ts` with Node's built-in test runner via `--import tsx`; uses `mongodb-memory-server`, so no `.env` or local MongoDB is needed. Add new test files to the script.
- CI: `.github/workflows/ci.yml` runs on every push and pull request (Node 20) with `npm ci`, `npx tsc --noEmit`, `npm test`, and `npm run build`.
- `node --import tsx --test --test-name-pattern="<name>" tests/auth.test.ts` — run tests matching a name.
- No lint or formatter script is configured.
- Use npm (`package-lock.json` is the only lockfile). `package.json` currently has an uncommitted `packageManager: pnpm` field; don't switch package managers or lockfiles unless asked.

## Structure and conventions

- Task layers: `routes.ts` → `controller.ts` (validation + `{ success, data?, message? }` responses) → `repository.ts` → `model.ts` (Mongoose `TaskModel`). Validation/normalization lives in `validation.ts` and is shared by POST/PATCH. Persistence changes belong in `repository.ts`. `GET /api/tasks` accepts `page` (default `1`) and `limit` (default `20`, max `100`) and returns `pagination` metadata. All `/api/tasks` routes require `requireAuth`; tasks store `userId` from `req.userId` (never the request body), every repository query is scoped by `userId`, other users' tasks return `404 "Task not found"`, and list `total` counts only the current user's tasks.
- Auth/user layers: `auth/routes.ts` → `auth/controller.ts` (validation in `auth/validation.ts`) → `users/repository.ts` → `users/model.ts`; `auth/service.ts` signs/verifies JWTs and `src/middleware/auth.ts` (`requireAuth`) validates `Authorization: Bearer <token>` and attaches `req.userId` (typed in `src/types/express.d.ts`). Users store only `passwordHash` (bcrypt); repository returns the public `User` shape without it. `POST /api/auth/register` returns `201`, invalid input `400`, duplicate email `409`. `POST /api/auth/login` verifies the hash and returns `200` with `data: { token, user }` (JWT `{ userId }`, 1h expiry) or generic `401 "Invalid email or password"`. `GET /api/auth/me` is protected by `requireAuth` and returns `200` with the current user or `401 "Unauthorized"`. `POST /api/auth/forgot-password` takes `{ email }`, always returns the same generic `200` for unknown emails, stores a sha256 token hash + 15-minute expiry on the user, and emails the raw reset link. `POST /api/auth/reset-password` takes `{ token, newPassword }`, rejects invalid/expired tokens with `400`, hashes the new password, and atomically consumes the token so it is single-use.
- Email: `auth/email.ts` uses Nodemailer for welcome and password reset emails (both `text` and clickable `html` bodies). With `SMTP_HOST` set it uses configured SMTP (`SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM`); `MAIL_FROM` falls back to `SMTP_USER` and whitespace is stripped from `SMTP_PASS`. In non-production without `SMTP_HOST` it auto-creates an Ethereal test account and logs the preview URL (`CLIENT_URL` builds links). Register and forgot-password fire mailer calls without awaiting; mail failures are logged only and never fail the HTTP request.
- `src/modules/shared/counter.ts` owns `CounterModel` and `nextSequence(counterId)`, used by tasks (`"tasks"`) and users (`"users"`).
- `src/config/db.ts` owns `connectDB`/`disconnectDB` via `MONGODB_URI` (only that env var is read; `MONGODB_USERNAME`/`PASSWORD` are unused). `app.ts` never connects itself so tests can import it before connecting.
- `src/docs/openapi.ts` is the manual OpenAPI 3 spec served at `/openapi.json`; Swagger UI is mounted at `/docs` in `src/app.ts` before the 404 handler. Update the spec whenever routes or request/response shapes change.
- Error handling lives in `src/app.ts`: malformed JSON → 400, unknown routes → JSON 404, and Express 5 forwards async controller/storage failures to the final error handler → generic JSON 500. Keep the 4-argument error handler last and preserve the JSON response shape.
- Relative imports in `src/` and `tests/` use explicit `.ts` extensions; `tsconfig.json` (`module: NodeNext`, `rewriteRelativeImportExtensions`) rewrites `src` imports to `.js` on build. `server.ts` imports `./src/app.js` — keep explicit extensions and don't "normalize" either style.
- `tsconfig.json` uses `rootDir: "."`, so build output mirrors the source tree (`dist/server.js`, `dist/src/...`); tests are not built. `dist/` is gitignored.
- Task and user IDs are numeric and generated atomically from the shared `counters` collection (`_id: "tasks"` / `"users"`), with unique indexes on `tasks.id` and `users.id`. Deleting tasks does not reuse IDs. User emails are unique, lowercase, and trimmed.
- Tests use `mongodb-memory-server`: `before` starts MongoDB and calls `connectDB`, `beforeEach` clears the relevant collections, and `after` disconnects/stops it. The first test run downloads the MongoDB binary.
- `.env` is gitignored; `.env.example` is the template. Never commit real credentials.
