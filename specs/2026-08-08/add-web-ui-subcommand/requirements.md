# Requirements: `web ui` subcommand — TSX hello-world on TanStack Router + Blueprint

## 1. Background

`web` is currently a container command with exactly one child. `registerWebCommand`
(`src/commands/web/index.ts:5`) creates the `web` command and delegates to
`registerWebServeCommand` (`src/commands/web/serve.ts:31`), which starts the NestJS application
built by `serveWeb` (`src/web/main.ts:40`). That application is entirely machine-facing: three
REST controllers, a GraphQL module, and an MCP server. **There is no HTML surface anywhere in the
repository, and no `.tsx` file exists** — `find src -name '*.tsx'` is empty and no file under
`src/` imports `react`.

The browser-facing dependencies are nevertheless already installed and declared, and have been
since before this spec:

| Package | Declared as | Installed version |
| --- | --- | --- |
| `react` | dependency | 18.3.1 |
| `react-dom` | dependency | 18.3.1 |
| `@blueprintjs/core` | dependency | 6.18.0 |
| `@tanstack/react-router` | dependency | 1.170.23 |
| `@types/react`, `@types/react-dom` | devDependency | 18.3.31 / 18.3.7 |

`tsconfig.base.json:30` already sets `"jsx": "react-jsx"`. So the type-level groundwork is laid
and unused; what is missing is a bundler, a browser-safe `lib`, an HTTP surface that serves HTML,
and the command that starts it.

Two facts about the existing configuration constrain the design and are easy to miss:

1. **`tsconfig.base.json` declares no `lib`.** With `"target": "esnext"` and `"types": ["node"]`,
   the default library set has no DOM. `document.getElementById(...)` in a `.tsx` file will not
   typecheck today.
2. **No bundler is a declared dependency.** `node_modules/.bin/vite` exists only transitively via
   `vitest`, and `esbuild` is absent from `node_modules` entirely. React 18 and
   `@blueprintjs/core` cannot be loaded into a browser directly from `node_modules` as ESM, so a
   real bundling step is required rather than an import-map shortcut.

## 2. Goal

`harmonia-aquila web ui` starts an HTTP server that serves a single hello-world page. The page is
authored in TSX, rendered by React 18, routed by TanStack Router, and styled with
`@blueprintjs/core` components and stylesheet. The command takes `--host` and `--port` only — it
MUST NOT require `--source-dir` or `--dest-dir`. `web serve` and every existing REST, GraphQL and
MCP surface behave exactly as they do today.

## 3. Scope

### In scope

- `src/commands/web/ui.ts` — **new**; the `ui` subcommand registration and option parsing
- `src/commands/web/index.ts` — registers the new subcommand alongside `serve`
- `src/web/ui-main.ts` — **new**; `createUiApp` / `serveUi` bootstrap
- `src/web/modules/ui.module.ts` — **new**; Nest module wiring the UI controller
- `src/web/controllers/ui.controller.ts` — **new**; serves the HTML shell and built assets
- `src/web/ui-assets.ts` — **new**; pure asset-path resolution and existence checks
- `src/ui/main.tsx` — **new**; React entry point
- `src/ui/routes.tsx` — **new**; TanStack Router route tree and the hello-world page
- `src/ui/index.html` — **new**; static HTML shell
- `src/ui/css-modules.d.ts` — **new**; `declare module '*.css'` ambient declaration
- `scripts/build-ui.mjs` — **new**; esbuild bundle script
- `tsconfig.base.json`, `tsconfig.build.json` — `lib` and UI-exclusion adjustments
- `package.json` — `esbuild` devDependency; `build:ui` script; `build` chains both
- `__tests__/commands/web/ui.test.ts`, `__tests__/web/ui-assets.test.ts` — **new**
- `docs/web-ui.md` — **new**; `README.md` gains a pointer to it

### Out of scope

- **`src/web/main.ts`, `src/web/modules/app.module.ts` and every existing controller.** The UI
  runs as a *separate* Nest application (design.md §3). The existing app module MUST NOT gain the
  UI controller, because `createWebApp` requires `WebRoots` and normalizes them through
  `normalizeWebRoots` (`src/web/main.ts:27`) — wiring the UI into it would force `web ui` to
  demand `--source-dir` and `--dest-dir` for a page that reads no music files.
- **`web serve`, its options, its defaults, and `__tests__/commands/web/serve.test.ts`.** Untouched.
- **Any REST, GraphQL or MCP surface.** No schema, resolver, `schema.gql`, or MCP tool changes.
- **The Bruno collection under `collections/`.** No HTTP API is added — only an HTML page and two
  static assets — so there is nothing to smoke there.
- **File-based routing / TanStack Router codegen.** The route tree is code-based
  (`createRootRoute` + `createRoute` + `createRouter`). The file-based router plugin requires a
  Vite/Rspack build pipeline that this spec deliberately does not introduce.
- **`@tanstack/react-query`, `@blueprintjs/icons`, `@blueprintjs/table`, `normalize.css`,
  React Router, Vite, Webpack.** No dependency beyond `esbuild` is added.
- **Hot module reload, watch mode, dev/prod bundle split, source maps for the client bundle,
  minification.** A single unminified bundle is sufficient and keeps `scripts/build-ui.mjs` small.
- **Authentication, CORS, CSP, and any production-hardening of the UI server.** It binds
  `127.0.0.1` by default and is a local development surface.
- **Tests for `.tsx` files.** See NFR-10 — the vitest `include` and coverage `include` globs are
  `.ts`-only, and this spec does not widen them.

## 4. Functional Requirements

- **FR-1** `registerWebCommand` (`src/commands/web/index.ts:5`) MUST register a `ui` subcommand on
  the same `web` command object that `serve` is registered on, via a new
  `registerWebUiCommand(webCommand)` exported from `src/commands/web/ui.ts`. The existing
  `registerWebServeCommand(webCommand)` call MUST be left in place and unchanged, so
  `harmonia-aquila web --help` lists both `serve` and `ui`.
- **FR-2** The `ui` subcommand MUST accept `--host <host>` defaulting to `127.0.0.1` and
  `--port <port>` defaulting to `3001`.
  - **FR-2a** The default port MUST NOT be `3000`, so `web ui` and `web serve` can run
    simultaneously without a bind conflict.
  - **FR-2b** Port parsing MUST reject any value that is not an integer in `[0, 65535]` with the
    message `--port must be an integer between 0 and 65535`, matching `parsePort`
    (`src/commands/web/serve.ts:13`) exactly. The rejection MUST surface through
    `command.error(...)` so Commander's exit path is identical to `serve`'s.
  - **FR-2c** The subcommand MUST NOT define `--source-dir` or `--dest-dir`, and MUST NOT fail
    when they are absent.
- **FR-3** A new `serveUi({ host, port })` exported from `src/web/ui-main.ts` MUST create and
  listen on a Nest application, and MUST log a ready event through the existing logging stack —
  `createWebLogger` (`src/web/logging/web-logger.ts`), `WebLogger`, `WebLoggingMiddleware` and
  `WebLoggingExceptionFilter` — mirroring `serveWeb` (`src/web/main.ts:40`).
  - **FR-3a** The ready log event name MUST be `web.ui.ready`, distinct from `serveWeb`'s
    `web.server.ready`, so the two servers are distinguishable in logs.
  - **FR-3b** `serveUi` MUST NOT call `normalizeWebRoots` and MUST NOT construct a
    `WebPathResolver`.
- **FR-4** `src/ui/main.tsx` MUST be the client entry point: it MUST import the Blueprint
  stylesheet for its side effect, obtain the mount element by id, and render the TanStack Router
  `RouterProvider` into it with `createRoot` from `react-dom/client`.
  - **FR-4a** If the mount element is absent, the entry MUST throw a named error rather than
    passing `null` into `createRoot`.
- **FR-5** `src/ui/routes.tsx` MUST build the route tree with `createRootRoute`, one index route at
  path `/`, `createRouter`, and MUST export the router instance. The TanStack Router
  `Register` interface MUST be augmented so `RouterProvider` is typed without assertions.
- **FR-6** The index route's component MUST render the hello-world content using **at least two**
  `@blueprintjs/core` exports — `Card` and `H1` at minimum — so the dependency is exercised rather
  than merely imported, and the page MUST contain the literal text `Hello, world`.
- **FR-7** `scripts/build-ui.mjs` MUST bundle `src/ui/main.tsx` with `esbuild` into `build/ui/`,
  producing `main.js` and `main.css`, and MUST copy `src/ui/index.html` to `build/ui/index.html`.
  - **FR-7a** esbuild MUST run with `bundle: true`, `format: 'esm'`, `platform: 'browser'`, and a
    `jsx: 'automatic'` setting consistent with `tsconfig.base.json:30`.
  - **FR-7b** The CSS import in `main.tsx` MUST be emitted as a sibling `main.css`; the script MUST
    NOT require a separate CSS entry point.
  - **FR-7c** `process.env.NODE_ENV` MUST be defined at build time, because React 18's UMD-free
    ESM build references it and it is `undefined` in a browser.
- **FR-8** `package.json` MUST gain `esbuild` as a **devDependency** (not a dependency — it is a
  build-time tool and the served bundle is static), a `build:ui` script running
  `node scripts/build-ui.mjs`, and the existing `build` script MUST chain the TypeScript build and
  the UI build so a single `npm run build` produces both.
- **FR-9** `src/web/controllers/ui.controller.ts` MUST serve `build/ui/index.html` at `GET /`,
  `build/ui/main.js` at `GET /main.js` with `Content-Type: text/javascript`, and
  `build/ui/main.css` at `GET /main.css` with `Content-Type: text/css`.
  - **FR-9a** A catch-all `GET` route MUST return `index.html` so client-side routes deep-link
    correctly. It MUST NOT shadow `/main.js` or `/main.css`.
- **FR-10** `src/web/ui-assets.ts` MUST export a pure resolver that, given a base directory,
  returns the absolute paths of the three assets, and an async check that reports which are
  missing. It MUST NOT import from `@nestjs/*`, so it is unit-testable without a Nest context.
  - **FR-10a** `serveUi` MUST run the check **before** `app.listen`, and MUST throw a
    `UserInputError` (`src/lib/errors.ts`) naming the missing files and instructing the operator to
    run `npm run build:ui`. Starting a server that would 404 its own bundle is not acceptable.
- **FR-11** `tsconfig.base.json` MUST gain a `lib` that includes DOM so the `.tsx` files typecheck
  (§1 fact 1), and `tsconfig.build.json` MUST exclude `src/ui` so `tsc -p tsconfig.build.json` does
  not emit unusable duplicates of the client code into `build/dist/ui/`.
  - **FR-11a** `src/ui` MUST remain inside the `include` of `tsconfig.json` and
    `tsconfig.eslint.json`, so the client code is still typechecked and still linted.
  - **FR-11b** `src/ui/css-modules.d.ts` MUST declare `'*.css'`, because
    `tsconfig.base.json:33` sets `noUncheckedSideEffectImports: true`, which makes the bare
    `import '@blueprintjs/core/lib/css/blueprint.css'` an error without it.
- **FR-12** Tests MUST cover, at minimum: `web ui --help` lists `--host` and `--port` and does
  **not** list `--source-dir`; a non-integer, negative, and out-of-range `--port` each rejected
  with the FR-2b message; `serveUi` invoked with the parsed `{ host, port }` including both
  defaults when neither flag is passed; the FR-10 resolver returning the three expected paths; and
  the FR-10 check reporting missing files for an empty directory and none for a complete one.
- **FR-13** `docs/web-ui.md` MUST document the build-then-serve two-step (`npm run build:ui`
  before `harmonia-aquila web ui`), the default host and port, the FR-10a missing-bundle error and
  its remedy, and the fact that the UI runs as a separate Nest application from `web serve`.
  `README.md` MUST link to it.

## 5. Non-Functional Requirements

- **NFR-1 (lint after every source code file modification)** After every modification of a source
  code file (`.ts`, `.tsx`) under `src/` or `__tests__/`, `npm run lint -- <modified-file>` MUST be
  run and any reported issues fixed before moving on. This applies per source-code edit, not
  per-task. Whole-codebase `npm run lint` MUST be reserved for final verification after all
  TypeScript modifications are complete.
  <!-- Note: the `lint` script is `eslint ./src ./__tests__`, so this form appends the path and
       lints the whole codebase plus that file. The substance — modified file linted, issues
       fixed — still holds. `scripts/build-ui.mjs` sits outside both linted roots; see NFR-11. -->
- **NFR-2 (typecheck)** `npm run build` MUST exit 0. The typecheck script is `build`, **not**
  `build:ts`.
- **NFR-3 (tests)** `npm test` MUST exit 0.
- **NFR-4 (no `npx`)** `npx` is forbidden in **all** forms. Use `./node_modules/.bin/<tool>` or
  `npm run <script>` exclusively. Note FR-8 deliberately invokes the bundler as
  `node scripts/build-ui.mjs` through esbuild's JS API rather than its CLI, which sidesteps the
  question entirely.
- **NFR-5 (file size)** No file produced or modified by this spec MAY exceed 200 lines.
- **NFR-6 (type safety)** Strict TypeScript; no `any`, no `// @ts-…` escapes, no non-null
  assertion on the FR-4a mount lookup.
- **NFR-7 (scope discipline)** `git --no-pager diff --stat src/web/main.ts
  src/web/modules/app.module.ts src/web/modules/graphql src/web/controllers/manage-albums.controller.ts
  src/web/controllers/manage-audiobooks.controller.ts src/web/controllers/mcp.controller.ts
  src/web/servers src/web/schemas src/lib src/commands/manage-albums src/commands/manage-audiobooks
  src/commands/web/serve.ts collections` MUST be empty after the spec.
- **NFR-8 (behavioural parity)** `harmonia-aquila web serve` MUST keep its current options,
  defaults, required-flag errors, `web.server.ready` log event, and every REST/GraphQL/MCP
  response. `__tests__/commands/web/serve.test.ts` MUST pass unmodified.
- **NFR-9 (dependency budget)** `esbuild` is the **only** permitted addition, and it MUST land in
  `devDependencies`. The four browser libraries in §1 are already declared and MUST NOT be
  re-added, re-pinned, or upgraded.
- **NFR-10 (coverage)** `npm run test:coverage` MUST still meet the `vitest.config.ts` thresholds —
  85% statements, 85% lines, 90% functions, 70% branches. Note that `coverage.include` is
  `['src/**/*.ts']` and `test.include` is `['__tests__/**/*.test.ts']`, so the new `.tsx` files are
  outside both globs and contribute no uncovered lines. The new `.ts` files —
  `src/commands/web/ui.ts`, `src/web/ui-main.ts`, `src/web/ui-assets.ts`,
  `src/web/controllers/ui.controller.ts`, `src/web/modules/ui.module.ts` — **are** counted, which
  is why FR-10 pushes the testable logic into a Nest-free module.
- **NFR-11 (build script is not linted)** `scripts/build-ui.mjs` falls outside `eslint ./src
  ./__tests__` and outside every `tsconfig` `include`. It MUST therefore be kept minimal and
  dependency-free beyond `esbuild` and `node:fs`/`node:path`. Do **not** widen the lint or
  typecheck globs to reach it — that is a larger change than this spec justifies.

## 6. Acceptance Criteria

1. `npm run build` exits 0 and produces `build/ui/index.html`, `build/ui/main.js` and
   `build/ui/main.css` (FR-7, FR-8, NFR-2).
2. `node build/dist/index.js web --help` lists both `serve` and `ui` (FR-1).
3. `node build/dist/index.js web ui --help` lists `--host` and `--port` and does not list
   `--source-dir` or `--dest-dir` (FR-2c).
4. `node build/dist/index.js web ui` starts without any directory flag; `curl -s
   http://127.0.0.1:3001/` returns HTML containing the mount element id, and
   `curl -s http://127.0.0.1:3001/main.js` returns a non-empty bundle (FR-2, FR-9).
5. Loading `http://127.0.0.1:3001/` in a browser shows the Blueprint-styled `Hello, world` card
   with no console errors (FR-4, FR-5, FR-6).
6. With `build/ui/` deleted, `web ui` exits with the FR-10a error naming the missing files and
   mentioning `npm run build:ui`, and no server is left listening (FR-10a).
7. `node build/dist/index.js web serve --source-dir <a> --dest-dir <b>` behaves exactly as before
   (NFR-8).
8. `npm run lint`, `npm run build`, `npm test` and `npm run test:coverage` all exit 0, the last
   meeting every threshold (NFR-10).
9. `wc -l` on every file created or modified is ≤ 200 (NFR-5).
10. `git --no-pager diff --stat` lists only the files in `design.md` §2; every NFR-7 path is
    absent.
