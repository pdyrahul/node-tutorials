# AGENTS.md

Express 5 + TypeScript REST API for managing tasks. ESM (`"type": "module"`), strict TS.
Entrypoint `server.ts` (fixed port `8080`) imports `src/app.ts`, which mounts the task module at `/api/tasks`.

## Commands

- `npm run dev` — run via `tsx watch server.ts`, no build needed.
- `npx tsc --noEmit` — typecheck.
- `npm run build` — compile to `dist/`; `npm start` runs `dist/server.js` (requires build first).
- `npm test` — runs `tests/tasks.test.ts` with Node's built-in test runner via `--import tsx`.
- npm is the package manager (`package-lock.json` is the only lockfile).

## Structure and conventions

- Task layers: `routes.ts` → `controller.ts` (validation + `{ success, data?, message? }` responses) → `repository.ts` → JSON file. Validation/normalization lives in `validation.ts` and is shared by POST/PATCH. Persistence changes belong in `repository.ts`.
- Relative imports in `src/` use explicit `.ts` extensions; `tsconfig.json` (`module: NodeNext`, `rewriteRelativeImportExtensions`) rewrites them to `.js` on build. `server.ts` imports `./src/app.js` — keep explicit extensions and don't "normalize" either style.
- `tsconfig.json` uses `rootDir: "."`, so build output mirrors the source tree (`dist/server.js`, `dist/src/...`). `dist/` is gitignored.
- Repository resolves storage via `TASKS_FILE` env var when set, otherwise `resolve(process.cwd(), "src/data/task.json")`: run the server from the repo root. CRUD requests overwrite this tracked file with no concurrency protection — tests use `TASKS_FILE` and a temp file.
- New task IDs are `max(existing id) + 1`.
