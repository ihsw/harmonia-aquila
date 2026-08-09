# Tasks: `web ui` subcommand — TSX hello-world on TanStack Router + Blueprint

> ## Hard constraints (re-read before starting)
>
> - **DO NOT START** any task below until the user explicitly directs you to. This file is
>   delivered as a plan, not as a work order.
> - **No `npx`** in any form. Forbidden in **all** invocations (no `--no-install`, no one-off
>   `tsc`/`esbuild`/`vitest` runs). Any command line containing the substring `npx` is a violation
>   and must be rewritten before execution. Use `./node_modules/.bin/<tool>` or
>   `npm run <script>` exclusively.
> - **No edits outside the `design.md` §2 file list** (NFR-7). In particular `src/web/main.ts`,
>   `src/web/modules/app.module.ts`, `src/commands/web/serve.ts`, `src/lib/**` and
>   `__tests__/commands/web/serve.test.ts` are frozen. If a real bug surfaces there, STOP and
>   surface it; do not patch silently.
> - After **every** source code file modification (a `.ts` or `.tsx` edit), run
>   `npm run lint -- <modified-file>` and fix any reported issues before moving on (NFR-1). This
>   MUST lint only the file just modified. Do this per source-code edit, not per-task.
> - Run whole-codebase `npm run lint` only as a last-call verification after all TypeScript
>   modifications are complete — **not** as a pre-flight baseline.
> - Mark the matching `- [x]` checkbox **immediately** when each task is finished, so progress is
>   resumable.
> - Only **one** dependency may be added: `esbuild`, in `devDependencies` (NFR-9).

## Phase 1 — Pre-flight

### 1.1 Confirm clean baseline

- [ ] Do **not** run whole-codebase `npm run lint` as a pre-flight baseline; reserve it for final
      verification after all TypeScript modifications are complete.
- [ ] Run `npm test` and capture the pass/fail counts as the baseline.
- [ ] Run `npm run test:coverage` and record the four current percentages, so NFR-10 regressions
      are attributable.
- [ ] Confirm `react`, `react-dom`, `@blueprintjs/core` and `@tanstack/react-router` resolve at
      the versions in `requirements.md` §1, and that `esbuild` is absent.
- [ ] Snapshot `git status` — the tree is expected to be clean.

### 1.2 Install the one permitted dependency

- [ ] `npm install --save-dev esbuild`
- [ ] Confirm `package.json` shows `esbuild` under `devDependencies` **only**, and that no other
      entry in `dependencies` or `devDependencies` changed (NFR-9).

## Phase 2 — Configuration

### 2.1 TypeScript configuration (FR-11)

- [ ] Add `"lib": ["esnext", "dom", "dom.iterable"]` to `tsconfig.base.json` per `design.md` §8.
- [ ] Add `"src/ui"` to the `exclude` array of `tsconfig.build.json`.
- [ ] Leave `tsconfig.json` and `tsconfig.eslint.json` untouched; confirm both still glob `src`
      so `src/ui` stays typechecked and linted (FR-11a).
- [ ] Run `npm run build` and confirm it still exits 0 before any new source exists.

### 2.2 Build scripts (FR-8)

- [ ] Add `build:ts` (`tsc -p tsconfig.build.json`) and `build:ui` (`node scripts/build-ui.mjs`)
      to `package.json`; change `build` to `npm run build:ts && npm run build:ui`.
- [ ] Note that `build:ui` will fail until Phase 3 lands `scripts/build-ui.mjs`; that is expected.

## Phase 3 — Client code

### 3.1 Ambient CSS declaration

- [ ] Create `src/ui/css-modules.d.ts` declaring `'*.css'` (FR-11b — required because
      `noUncheckedSideEffectImports` is on).
- [ ] Run `npm run lint -- src/ui/css-modules.d.ts`. Fix issues. Re-run until clean.

### 3.2 Route tree and hello-world page

- [ ] Create `src/ui/routes.tsx` per `design.md` §6: `createRootRoute`, one index route at `/`,
      `createRouter`, exported `router`, and the `Register` module augmentation (FR-5).
- [ ] Implement `HelloWorldPage` using **at least** `Card` and `H1` from `@blueprintjs/core`, and
      rendering the literal text `Hello, world` (FR-6).
- [ ] Run `npm run lint -- src/ui/routes.tsx`. Fix issues. Re-run until clean.

### 3.3 React entry point

- [ ] Create `src/ui/main.tsx` per `design.md` §6: side-effect import of
      `@blueprintjs/core/lib/css/blueprint.css`, `document.getElementById('root')`, an explicit
      `null` check that **throws** (FR-4a — no non-null assertion, NFR-6), then
      `createRoot(...).render(<RouterProvider router={router} />)`.
- [ ] Run `npm run lint -- src/ui/main.tsx`. Fix issues. Re-run until clean.

### 3.4 HTML shell

- [ ] Create `src/ui/index.html` with `<div id="root">`, a `/main.css` stylesheet link, and a
      `<script type="module" src="/main.js">` tag. The id MUST match §3.3.

### 3.5 esbuild build script

- [ ] Create `scripts/build-ui.mjs` per `design.md` §7 — `bundle`, `format: 'esm'`,
      `platform: 'browser'`, `jsx: 'automatic'`, the `process.env.NODE_ENV` define (FR-7c),
      `outdir: 'build/ui'`, then copy `src/ui/index.html` into `build/ui/`.
- [ ] Keep it dependency-free beyond `esbuild` and `node:fs`/`node:path` (NFR-11); it is outside
      the lint and typecheck globs, so do **not** widen those globs to reach it.
- [ ] Run `npm run build:ui` and confirm `build/ui/main.js`, `build/ui/main.css` and
      `build/ui/index.html` all exist and are non-empty (FR-7, FR-7b).

## Phase 4 — Server code

### 4.1 Asset resolution (FR-10)

- [ ] Create `src/web/ui-assets.ts` exporting `uiAssetPaths`, `missingUiAssets`,
      `assertUiAssetsPresent` and `defaultUiAssetDir` per `design.md` §5.
- [ ] `defaultUiAssetDir` MUST resolve `build/ui` from `import.meta.url`, **not** `process.cwd()`.
- [ ] Import **nothing** from `@nestjs/*` in this file (FR-10, NFR-10).
- [ ] `assertUiAssetsPresent` MUST throw `UserInputError` from `src/lib/errors.js` naming the
      missing files and mentioning `npm run build:ui` (FR-10a).
- [ ] Run `npm run lint -- src/web/ui-assets.ts`. Fix issues. Re-run until clean.

### 4.2 UI controller (FR-9)

- [ ] Create `src/web/controllers/ui.controller.ts` serving `GET /` → `index.html`,
      `GET /main.js` → `text/javascript`, `GET /main.css` → `text/css`.
- [ ] Register the two asset routes **before** the catch-all so the wildcard cannot shadow them
      (FR-9a; see the `design.md` §9 risk row).
- [ ] Add the catch-all `GET` returning `index.html` for client-side deep links.
- [ ] Run `npm run lint -- src/web/controllers/ui.controller.ts`. Fix issues. Re-run until clean.

### 4.3 UI module

- [ ] Create `src/web/modules/ui.module.ts` exporting `createUiModule()` wiring only
      `UiController`. Do **not** touch `src/web/modules/app.module.ts` (NFR-7).
- [ ] Run `npm run lint -- src/web/modules/ui.module.ts`. Fix issues. Re-run until clean.

### 4.4 Bootstrap

- [ ] Create `src/web/ui-main.ts` exporting `createUiApp` and `serveUi` per `design.md` §3,
      reusing `createWebLogger`, `WebLogger`, `WebLoggingMiddleware` and
      `WebLoggingExceptionFilter`.
- [ ] Call `assertUiAssetsPresent` **before** `app.listen` (FR-10a) — a failed check MUST leave
      nothing listening.
- [ ] Log `event: 'web.ui.ready'`, not `web.server.ready` (FR-3a).
- [ ] Do **not** call `normalizeWebRoots` or construct a `WebPathResolver` (FR-3b).
- [ ] Run `npm run lint -- src/web/ui-main.ts`. Fix issues. Re-run until clean.

## Phase 5 — Command wiring

### 5.1 The `ui` subcommand

- [ ] Create `src/commands/web/ui.ts` exporting `registerWebUiCommand(program: Command)`.
- [ ] Options: `--host <host>` default `127.0.0.1`, `--port <port>` default `3001` (FR-2, FR-2a).
      Do **not** define `--source-dir` or `--dest-dir` (FR-2c).
- [ ] Duplicate `parsePort` locally with the identical message
      `--port must be an integer between 0 and 65535` (FR-2b, `design.md` §4). Do **not** edit
      `src/commands/web/serve.ts` to export it.
- [ ] Surface rejections through `command.error(...)` so the exit path matches `serve`.
- [ ] Run `npm run lint -- src/commands/web/ui.ts`. Fix issues. Re-run until clean.

### 5.2 Register it

- [ ] Edit `src/commands/web/index.ts` to import and call `registerWebUiCommand(webCommand)`,
      leaving the existing `registerWebServeCommand(webCommand)` call untouched (FR-1).
- [ ] Run `npm run lint -- src/commands/web/index.ts`. Fix issues. Re-run until clean.

## Phase 6 — Tests

### 6.1 Command tests

- [ ] Create `__tests__/commands/web/ui.test.ts`, modelled on the existing
      `__tests__/commands/web/serve.test.ts` (mock the bootstrap module with `vi.mock`).
- [ ] Cover: `--help` lists `--host` and `--port` and does **not** list `--source-dir`;
      non-integer, negative and out-of-range `--port` each rejected with the FR-2b message;
      `serveUi` called with `{ host: '127.0.0.1', port: 3001 }` when no flags are passed; and with
      the parsed values when both are (FR-12).
- [ ] Run `npm run lint -- __tests__/commands/web/ui.test.ts`. Fix issues. Re-run until clean.

### 6.2 Asset resolution tests

- [ ] Create `__tests__/web/ui-assets.test.ts` covering `uiAssetPaths` returning the three
      expected paths; `missingUiAssets` reporting all three for an empty temp dir and none for a
      complete one; and `assertUiAssetsPresent` throwing `UserInputError` whose message names the
      missing files and mentions `npm run build:ui` (FR-12).
- [ ] Run `npm run lint -- __tests__/web/ui-assets.test.ts`. Fix issues. Re-run until clean.

## Phase 7 — Verification

### 7.1 Full lint + typecheck + test

- [ ] `npm run lint` — whole-codebase last-call lint after all TypeScript modifications are
      complete; exit 0.
- [ ] `npm run build` — exit 0; confirm `build/ui/index.html`, `build/ui/main.js` and
      `build/ui/main.css` all exist (acceptance criterion 1).
- [ ] `npm test` — exit 0; baseline pass count from 1.1 plus the new cases.
- [ ] `npm run test:coverage` — exit 0 and every threshold met: 85% statements, 85% lines,
      90% functions, 70% branches (NFR-10).

### 7.2 CLI surface

- [ ] `node build/dist/index.js web --help` — lists both `serve` and `ui` (criterion 2).
- [ ] `node build/dist/index.js web ui --help` — lists `--host`/`--port`, omits `--source-dir` and
      `--dest-dir` (criterion 3).

### 7.3 Runtime smoke check

- [ ] `node build/dist/index.js web ui` with no directory flags — starts and logs `web.ui.ready`.
- [ ] `curl -s http://127.0.0.1:3001/` — HTML containing the mount element id (criterion 4).
- [ ] `curl -sI http://127.0.0.1:3001/main.js` — `200` with `Content-Type: text/javascript`;
      repeat for `/main.css` with `text/css` (FR-9, FR-9a).
- [ ] Load `http://127.0.0.1:3001/` in a browser — Blueprint-styled `Hello, world` card, no
      console errors (criterion 5).
- [ ] Move `build/ui` aside and re-run `web ui` — exits with the FR-10a error naming the missing
      files and mentioning `npm run build:ui`, with nothing left listening (criterion 6). Restore
      `build/ui` afterwards.

### 7.4 Parity and scope verification

- [ ] `node build/dist/index.js web serve --source-dir <a> --dest-dir <b>` — behaves exactly as
      before (criterion 7, NFR-8).
- [ ] Confirm `__tests__/commands/web/serve.test.ts` passed unmodified (NFR-8).
- [ ] `git --no-pager diff --stat` on every NFR-7 path — output MUST be empty.
- [ ] `git --no-pager diff --stat` overall — MUST list only the files in `design.md` §2.
- [ ] `wc -l` on every created or modified file — all ≤ 200 (NFR-5, criterion 9).

## Phase 8 — Documentation

### 8.1 Write `docs/web-ui.md`

- [ ] Document the two-step `npm run build:ui` → `harmonia-aquila web ui` flow, the `127.0.0.1`
      / `3001` defaults, the FR-10a missing-bundle error and its remedy, and that the UI is a
      **separate** Nest application from `web serve` and needs no `--source-dir`/`--dest-dir`
      (FR-13).
- [ ] Record the `design.md` §8 trade-off: DOM now sits in the shared `lib`.

### 8.2 Link it

- [ ] Add a link to `docs/web-ui.md` from `README.md` (FR-13).

<!--
  Optional pattern: append blockquoted "> Notes:" beneath any phase as the agent records context
  discovered during execution.
-->
