# AGENTS.md

Express 5 + TypeScript REST API for managing tasks. ESM (`"type": "module"`), strict TS.
Entrypoint `server.ts` (fixed port `8080`) imports `src/app.ts`, which mounts the task module at `/api/tasks`.

## Commands

- `npm run dev` — run via `tsx watch server.ts`, no build needed.
- `npx tsc --noEmit` — typecheck.
- `npm run build` — compile to `dist/`; `npm start` runs `dist/server.js` (requires build first).
- No test framework exists; `npm test` is a placeholder that exits 1. Verify with typecheck + manual HTTP requests.
- `package-lock.json` is the lockfile (npm). `package.json` declares `packageManager: pnpm@...`, but there is no pnpm lockfile — don't switch package managers.

## Structure and conventions

- Task layers: `routes.ts` → `controller.ts` (validation + `{ success, data?, message? }` responses) → `service.ts` → `repository.ts` → JSON file. Persistence changes belong in `repository.ts`.
- Relative imports in `src/` use explicit `.ts` extensions; `tsconfig.json` (`module: NodeNext`, `rewriteRelativeImportExtensions`) rewrites them to `.js` on build. `server.ts` imports `./src/app.js` — keep explicit extensions and don't "normalize" either style.
- `tsconfig.json` uses `rootDir: "."`, so build output mirrors the source tree (`dist/server.js`, `dist/src/...`). `dist/` is not gitignored — don't commit build output.
- Repository resolves storage via `resolve(process.cwd(), "src/data/task.json")`: run the server from the repo root. CRUD requests overwrite this tracked file with no concurrency protection — revert unintended edits after manual testing.
- New task IDs are `max(existing id) + 1`.
