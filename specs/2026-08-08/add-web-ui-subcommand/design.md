# Design: `web ui` subcommand — TSX hello-world on TanStack Router + Blueprint

> Scope reminder: this spec touches **only** `src/commands/web/{index,ui}.ts`, the new
> `src/ui/` and `src/web/ui-*` files, `src/web/controllers/ui.controller.ts`,
> `src/web/modules/ui.module.ts`, `scripts/build-ui.mjs`, the three `tsconfig` files,
> `package.json`, two new test files, and docs. No edits to `src/web/main.ts`,
> `src/web/modules/app.module.ts`, the existing controllers, `src/lib`, or
> `src/commands/web/serve.ts`. One new devDependency (`esbuild`), no `npx`.

## 1. Overview

The dominant pattern is **a second, parallel Nest application**. `serveWeb`
(`src/web/main.ts:40`) is left exactly as it is, and a sibling `serveUi` is added that composes
the same logging primitives against a much smaller module graph. This is the decisive structural
choice and it follows directly from FR-3b: `createWebApp` takes `WebRoots` and runs them through
`normalizeWebRoots`, so any UI controller mounted on the existing `AppModule` would inherit
`--source-dir`/`--dest-dir` as required flags. A hello-world page must not require a music
library to exist.

The second pattern is **build-time bundling with a static serve path** (FR-7, FR-9). esbuild
compiles `src/ui/main.tsx` and its imports — React, TanStack Router, Blueprint, and Blueprint's
stylesheet — into `build/ui/main.js` + `build/ui/main.css` ahead of time. The controller then does
nothing but stream three files from disk. The alternative, bundling in-memory at server start,
was rejected because it promotes `esbuild` from a devDependency to a runtime dependency
(NFR-9) and puts a compiler in the request path of a page that never changes between builds.

Because the bundle is produced ahead of time, the failure mode "server is up, bundle is missing"
becomes possible. FR-10a closes it by checking for all three assets *before* `app.listen`, and the
check lives in a Nest-free module (`src/web/ui-assets.ts`) so it can be unit-tested without
standing up a Nest context — which is also what keeps the NFR-10 coverage thresholds reachable.

## 2. File layout

### New files

```
src/commands/web/ui.ts                 (~55 LOC)  command registration + port parsing
src/web/ui-main.ts                     (~55 LOC)  createUiApp / serveUi
src/web/modules/ui.module.ts           (~20 LOC)  Nest module
src/web/controllers/ui.controller.ts   (~55 LOC)  GET /, /main.js, /main.css, catch-all
src/web/ui-assets.ts                   (~45 LOC)  pure path resolution + existence check
src/ui/main.tsx                        (~25 LOC)  React entry
src/ui/routes.tsx                      (~50 LOC)  route tree + hello-world page
src/ui/index.html                      (~15 LOC)  static shell
src/ui/css-modules.d.ts                (~3 LOC)   declare module '*.css'
scripts/build-ui.mjs                   (~40 LOC)  esbuild bundle + html copy
__tests__/commands/web/ui.test.ts      (~90 LOC)
__tests__/web/ui-assets.test.ts        (~60 LOC)
docs/web-ui.md                         (~60 LOC)
```

### Modified files

```
src/commands/web/index.ts     +2 lines (import + registerWebUiCommand call)
tsconfig.base.json            +1 line  ("lib")
tsconfig.build.json           +1 line  ("exclude" gains "src/ui")
package.json                  +2 scripts, +1 devDependency
README.md                     +1 link
```

### Files explicitly NOT modified

- `src/web/main.ts` — `serveWeb` and `createWebApp` stay byte-identical (NFR-8).
- `src/web/modules/app.module.ts` — the UI controller is deliberately **not** registered here
  (FR-3b); adding it would drag `WebRoots` into the UI command.
- `src/commands/web/serve.ts` — `parsePort` is **re-implemented**, not extracted; see §4.
- `tsconfig.json`, `tsconfig.eslint.json` — `src/ui` must stay inside their `include` (FR-11a),
  and both already glob `src`, so neither needs an edit.
- `__tests__/commands/web/serve.test.ts` — must pass unmodified (NFR-8).

## 3. Server composition

`serveUi` mirrors `serveWeb`'s shape so the two read alike, minus the roots:

```ts
// src/web/ui-main.ts
export interface ServeUiOptions {
  host: string
  logger?: Logger
  port: number
}

export async function createUiApp(options: CreateUiAppOptions = {}): Promise<INestApplication> {
  const logger = options.logger ?? createWebLogger()
  const app = await NestFactory.create(createUiModule(), { logger: new WebLogger(logger) })
  const requestLogging = new WebLoggingMiddleware(logger)

  app.use(requestLogging.use.bind(requestLogging))
  app.useGlobalFilters(new WebLoggingExceptionFilter(app.getHttpAdapter(), logger))

  return app
}

export async function serveUi(options: ServeUiOptions): Promise<INestApplication> {
  const logger = options.logger ?? createWebLogger()

  await assertUiAssetsPresent(uiAssetPaths(defaultUiAssetDir()))   // FR-10a, BEFORE listen
  const app = await createUiApp({ logger })
  await app.listen(options.port, options.host)
  logger.info({ event: 'web.ui.ready', host: /* … */, port: /* … */ })

  return app
}
```

| Element | `serveWeb` (unchanged) | `serveUi` (new) |
| --- | --- | --- |
| Module | `createAppModule(roots)` | `createUiModule()` |
| Requires `WebRoots` | yes | **no** (FR-3b) |
| Ready event | `web.server.ready` | `web.ui.ready` (FR-3a) |
| Pre-listen guard | none | `assertUiAssetsPresent` (FR-10a) |
| Logging stack | `WebLogger` + middleware + filter | identical |

## 4. Why `parsePort` is duplicated, not shared

`parsePort` (`src/commands/web/serve.ts:13`) is a 9-line module-private function. Exporting it
would mean editing `serve.ts`, which NFR-7 forbids and NFR-8 puts under a parity guarantee. The
cost of the duplication is nine lines; the cost of sharing it is either an edit to a
parity-frozen file or a new shared module whose only two consumers are these commands.

**Decision: duplicate it in `src/commands/web/ui.ts`, with the identical error string (FR-2b).**
If a third consumer ever appears, extracting to `src/commands/web/helpers/parse-port.ts` becomes
justified; two does not justify it. This is recorded as design.md §10 decision 1 so the reviewer
sees it was deliberate rather than overlooked.

## 5. Asset resolution (FR-10)

Kept free of `@nestjs/*` imports so it unit-tests as a plain function:

```ts
// src/web/ui-assets.ts
export interface UiAssetPaths {
  bundle: string
  shell: string
  stylesheet: string
}

export function uiAssetPaths(baseDir: string): UiAssetPaths {
  return {
    bundle: join(baseDir, 'main.js'),
    shell: join(baseDir, 'index.html'),
    stylesheet: join(baseDir, 'main.css'),
  }
}

export async function missingUiAssets(paths: UiAssetPaths): Promise<string[]> { /* access() each */ }

export async function assertUiAssetsPresent(paths: UiAssetPaths): Promise<void> {
  const missing = await missingUiAssets(paths)

  if (missing.length > 0) {
    throw new UserInputError(
      `UI assets are missing: ${missing.join(', ')}. Run "npm run build:ui" first.`,
    )
  }
}
```

`defaultUiAssetDir()` resolves `build/ui` relative to the compiled module via
`import.meta.url`, not `process.cwd()`, so the command works from any working directory.

## 6. Client code

`src/ui/index.html` is a fixed shell — it is copied verbatim, never templated:

```html
<div id="root"></div>
<link rel="stylesheet" href="/main.css" />
<script type="module" src="/main.js"></script>
```

`src/ui/routes.tsx` builds the tree code-first (FR-5) and augments `Register` so
`RouterProvider` needs no assertion (NFR-6):

```tsx
const rootRoute = createRootRoute({ component: () => <Outlet /> })
const indexRoute = createRoute({ component: HelloWorldPage, getParentRoute: () => rootRoute, path: '/' })

export const router = createRouter({ routeTree: rootRoute.addChildren([indexRoute]) })

declare module '@tanstack/react-router' {
  interface Register { router: typeof router }
}
```

`HelloWorldPage` uses `Card` and `H1` from `@blueprintjs/core` (FR-6) and renders the literal
`Hello, world`.

`src/ui/main.tsx` throws rather than asserting on a missing mount (FR-4a):

```tsx
import '@blueprintjs/core/lib/css/blueprint.css'

const container = document.getElementById('root')

if (container === null) {
  throw new Error('Root element #root was not found')
}

createRoot(container).render(<RouterProvider router={router} />)
```

## 7. Build pipeline (FR-7, FR-8)

```js
// scripts/build-ui.mjs
await build({
  bundle: true,
  define: { 'process.env.NODE_ENV': '"development"' },   // FR-7c
  entryPoints: ['src/ui/main.tsx'],
  format: 'esm',
  jsx: 'automatic',                                       // FR-7a, matches tsconfig jsx: react-jsx
  outdir: 'build/ui',
  platform: 'browser',
})
await copyFile('src/ui/index.html', 'build/ui/index.html')
```

esbuild emits `build/ui/main.css` automatically from the stylesheet import in `main.tsx`
(FR-7b) — no second entry point.

`package.json` scripts become:

| Script | Before | After |
| --- | --- | --- |
| `build` | `tsc -p tsconfig.build.json` | `npm run build:ts && npm run build:ui` |
| `build:ts` | *(absent)* | `tsc -p tsconfig.build.json` |
| `build:ui` | *(absent)* | `node scripts/build-ui.mjs` |

> Note: NFR-2 states the typecheck command is `npm run build`. That stays true — `build` still
> runs `tsc` first and still fails the whole chain on a type error. `build:ts` is introduced only
> so the two halves are separately runnable.

## 8. TypeScript configuration (FR-11)

| File | Change | Reason |
| --- | --- | --- |
| `tsconfig.base.json` | add `"lib": ["esnext", "dom", "dom.iterable"]` | no `lib` is set today, so DOM globals are absent and `document`/`createRoot` will not typecheck (requirements §1 fact 1) |
| `tsconfig.build.json` | `"exclude"` gains `"src/ui"` | prevents `tsc` emitting a broken duplicate of the client into `build/dist/ui/`; esbuild owns that code |
| `tsconfig.json` | none | already globs `src`, keeping `src/ui` typechecked (FR-11a) |
| `tsconfig.eslint.json` | none | already globs `src`, keeping `src/ui` linted (FR-11a) |

Adding DOM to the shared base is the accepted trade-off: server code gains the *ability* to
reference `document` without a compile error. The alternative — a separate `tsconfig.ui.json`
plus a second typecheck invocation plus an eslint `projectService` change — is a materially
larger configuration change than a hello-world page warrants. Recorded in §9 as a risk.

## 9. Risk Table

| Risk | Likelihood | Mitigation |
| --- | --- | --- |
| DOM in the shared `lib` lets server code use browser globals unnoticed | Medium | Documented trade-off (§8); no runtime effect; a future spec can split configs if server code starts drifting |
| esbuild version drifts from the transitive one vite already pulls | Low | Declared explicitly in `devDependencies` (FR-8) rather than relying on hoisting; the transitive copy is currently absent from `node_modules` anyway |
| Blueprint 6 expects `normalize.css`, omitted here | Low | Hello-world uses only `Card`/`H1`; if visual defects appear, note them rather than adding a dependency (NFR-9) |
| Catch-all route shadows `/main.js` and `/main.css` | Medium | FR-9a; register the two asset routes **before** the wildcard, and assert on it in acceptance criterion 4 |
| `build/` is gitignored, so a fresh clone has no `build/ui` | High (expected) | FR-10a turns it into an actionable error instead of a 404 page; documented in `docs/web-ui.md` (FR-13) |
| New `.ts` files drag coverage below thresholds | Medium | FR-10 isolates the logic into a Nest-free module; FR-12 mandates the specific cases; `.tsx` is outside both vitest globs (NFR-10) |
| Port 3001 already in use locally | Low | `--port` override; documented default |

## 10. Open decisions

1. **`parsePort` duplicated rather than extracted** (§4). Recommended: duplicate, on the grounds
   that extracting requires editing the parity-frozen `serve.ts`. Alternative: add
   `src/commands/web/helpers/parse-port.ts` and edit `serve.ts` to import it — which needs an
   explicit NFR-7 carve-out.
2. **Default port `3001`** (FR-2a). Recommended so `web serve` (3000) and `web ui` can run
   together. Alternative: reuse 3000 and document the conflict.

## 11. Verification

After every source code file edit:
1. `npm run lint -- <modified-file>` — lint only the file just modified (NFR-1)

Once at end of spec:
1. `npm run lint` — whole-codebase last-call lint after all TypeScript modifications are
   complete; must exit 0
2. `npm run build` — must exit 0 and produce all three files under `build/ui/`
3. `npm test` — must exit 0
4. `npm run test:coverage` — must exit 0 and meet every threshold (NFR-10)
5. `node build/dist/index.js web --help` — lists `serve` and `ui`
6. `node build/dist/index.js web ui --help` — lists `--host`/`--port`, omits `--source-dir`
7. `node build/dist/index.js web ui` then `curl -s http://127.0.0.1:3001/` — HTML shell; and
   `curl -sI http://127.0.0.1:3001/main.js` — `200` with `text/javascript`
8. `git --no-pager diff --stat <NFR-7 paths>` — must be empty
