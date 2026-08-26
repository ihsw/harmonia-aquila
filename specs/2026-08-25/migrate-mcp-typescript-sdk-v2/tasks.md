# Tasks — Clean-break migration to MCP TypeScript SDK v2

## Execution constraints

- Do not start implementation until this specification is approved.
- Do not use `npx`; use repository npm scripts or installed local binaries.
- Limit changes to the MCP v2 cutover, its tests, documentation, and live
  request assets. Do not redesign domain services or add tool features.
- Modify only one source code file at a time. Immediately after each source
  code file edit, run exactly `npm run lint -- <modified-file>` and resolve all
  findings before editing the next source file.
- Run whole-project lint and the complete test suite only after all planned
  edits and per-file lint checks are finished.
- Mark each task checkbox `[x]` immediately after its work and required
  verification are complete.
- Keep new and materially changed files at or below 300 lines where practical.
- Treat this as a coordinated breaking cutover. Do not add a legacy shim,
  fallback transport, dual-era router, or positive 2025 compatibility test.

## Phase 1 — Baseline and dependency cutover

### 1.1 Capture the pre-migration baseline

- [x] Record the current Node/npm versions, focused MCP test, full test, and
      build results without changing source files. Whole-project lint is
      intentionally reserved for final verification by the hard constraint.
- [x] Record any pre-existing failure separately so it is not attributed to the
      migration.
- [x] Inventory v1 imports, raw-shape registrations, `2025-11-25` fixtures,
      legacy initialization, and MCP Bruno files with `rg`.

> note: Baseline on Node 22.22.3/npm 10.9.8: focused MCP tests passed
> 30/30 and `npm run build` passed. The full suite had 14 pre-existing failures
> across five GraphQL/path tests because macOS realpath resolved `/var` as
> `/private/var`; the MCP migration must not increase that failure set.

### 1.2 Replace the package graph

- [x] Remove `@modelcontextprotocol/sdk` from `package.json`.
- [x] Add `@modelcontextprotocol/server@^2.0.0` and
      `@modelcontextprotocol/node@^2.0.0` to runtime dependencies.
- [x] Add `@modelcontextprotocol/client@^2.0.0` to development dependencies.
- [x] Declare `engines.node` as `>=20`.
- [x] Install with npm so `package-lock.json` reflects the new graph.
- [x] Inspect the installed public exports and type declarations for exact
      handler, Node adapter, guard, server, and client APIs before coding.
- [x] Confirm the lockfile has no dependency on
      `@modelcontextprotocol/sdk`.

> note: Installed split packages are all version 2.0.0. The public Node guards
> allow an omitted Origin for non-browser clients and reject missing/malformed
> Host or malformed/non-loopback Origin with their own 403 response.

## Phase 2 — Schema and registry migration

### 2.1 Convert album MCP schemas

- [x] Change `src/web/schemas/mcp/manage-albums.ts` to export complete Zod
      object schemas instead of raw shapes.
- [x] Preserve field optionality, defaults, refinements, and inferred service
      input behavior.
- [x] Run `npm run lint -- src/web/schemas/mcp/manage-albums.ts` immediately.

> note: The npm lint script always includes all source/test roots before the
> appended filename, so it reported intermediate unresolved v1 imports in
> other files. Direct local ESLint confirmed this modified schema file passes.

### 2.2 Convert audiobook MCP schemas

- [x] Change `src/web/schemas/mcp/manage-audiobooks.ts` to export complete Zod
      object schemas instead of raw shapes.
- [x] Preserve field optionality, defaults, refinements, and inferred service
      input behavior.
- [x] Run
      `npm run lint -- src/web/schemas/mcp/manage-audiobooks.ts` immediately.

### 2.3 Replace v1 registry types

- [x] Update `src/web/servers/mcp-tools/types.ts` to use public v2 server types
      and maintain the input-schema/callback relationship.
- [x] Remove `ToolCallback`, `ZodRawShapeCompat`, and other v1 compatibility
      imports or aliases.
- [x] Avoid `any`, package-internal imports, and broad casts.
- [x] Run `npm run lint -- src/web/servers/mcp-tools/types.ts` immediately.

> note: The heterogeneous registry now preserves each schema/callback pairing
> in a generic registration closure; no cast or type erasure is required.

### 2.4 Replace v1 result types

- [x] Update `src/web/servers/mcp-tools/helpers.ts` to import the result contract
      from a public v2 entry point.
- [x] Retain the established success/error helper semantics and text JSON result
      shape.
- [x] Run `npm run lint -- src/web/servers/mcp-tools/helpers.ts` immediately.

### 2.5 Update album tool registrations

- [x] Update each album tool registration to pass its complete object schema and use
      the typed v2 callback contract.
- [x] Preserve the tool names, ordering, service mappings, defaults, dry-run
      behavior, confinement checks, annotations, and result helpers.
- [x] After each individual album tool file edit, run exactly
      `npm run lint -- <that-modified-file>` before editing another source file.

> note: No album tool source edit was necessary: converting the imported schema
> values and the generic registration closure made every existing adapter infer
> its v2 input type. The type-aware lint pass covers all album tool files.

### 2.6 Update audiobook tool registrations

- [x] Update each audiobook tool registration to pass its complete object schema and
      use the typed v2 callback contract.
- [x] Preserve the tool names, ordering, service mappings, defaults, dry-run
      behavior, confinement checks, annotations, and result helpers.
- [x] After each individual audiobook tool file edit, run exactly
      `npm run lint -- <that-modified-file>` before editing another source file.

> note: No audiobook tool source edit was necessary for the same schema/closure
> reason; the type-aware lint pass covers all audiobook tool files.

## Phase 3 — Strict modern HTTP server

### 3.1 Build the v2 server factory

- [x] Refactor `src/web/servers/mcp-server.ts` so one composition function
      creates and configures a fresh v2 `McpServer` with all ten tools.
- [x] Construct one shared `createMcpHandler` with `legacy: 'reject'`.
- [x] Keep the modern response mode at `auto` behavior so clients can receive
      JSON or SSE as v2 requires.
- [x] Do not import or construct `StreamableHTTPServerTransport` or
      `NodeStreamableHTTPServerTransport`.
- [x] Run `npm run lint -- src/web/servers/mcp-server.ts` immediately.

### 3.2 Add the public Node adapter and lifecycle

- [x] Adapt the shared handler with `toNodeHandler` from the public Node package.
- [x] Pass the Nest-parsed body as the adapter's parsed-body argument.
- [x] Implement shutdown ownership and close the shared handler once during
      module destruction.
- [x] Verify the implementation does not re-read the consumed request stream or
      close per-request objects manually.
- [x] If these changes require a separate adapter source file, lint that file
      immediately after creating it and keep it below 300 lines.

> note: No separate adapter file was needed; `WebMcpServerFactory` owns the
> shared handler, its Node wrapper, and deterministic shutdown.

### 3.3 Harden the controller boundary

- [x] Update `src/web/controllers/mcp.controller.ts` to validate Host and Origin
      before dispatch, using public Node guard helpers where applicable.
- [x] Keep POST as the only dispatch method and return 405 with `Allow: POST`
      for GET and DELETE.
- [x] Hand response ownership to the Node adapter exactly once.
- [x] Do not inspect request bodies to choose a protocol era.
- [x] Run `npm run lint -- src/web/controllers/mcp.controller.ts` immediately.

### 3.4 Update dependency injection if required

- [x] Update only the necessary web module/provider files for the new handler
      ownership and lifecycle.
- [x] After each individual source file edit, run exactly
      `npm run lint -- <that-modified-file>` before continuing.
- [x] Confirm no provider creates a handler or transport for each request.

> note: Nest already owns `WebMcpServerFactory` as a singleton provider and
> invokes its module-destroy hook, so no module source edit was required.

## Phase 4 — Modern-only automated tests

### 4.1 Replace the raw legacy positive helper

- [x] Refactor `__tests__/web/mcp-test-helpers.ts` around the official v2 `Client` and
      HTTP client transport connected to the real ephemeral Nest endpoint.
- [x] Pin `2026-07-28`; do not enable automatic or legacy fallback negotiation.
- [x] Provide typed list/call helpers and deterministic client-then-app teardown.
- [x] Retain a small raw HTTP helper only for negative transport/security cases.
- [x] Remove legacy initialization and 2025 message builders.
- [x] Run `npm run lint -- __tests__/web/mcp-test-helpers.ts` immediately.

### 4.2 Rewrite controller protocol coverage

- [x] Update `__tests__/web/mcp.controller.test.ts` to prove modern
      discovery/list/call behavior through the official client.
- [x] Add raw negative coverage for a 2025 `initialize`, protocol metadata/header
      mismatch, malformed input, missing/malformed/non-loopback Host,
      malformed/non-loopback Origin, GET, DELETE, and absent sessions.
- [x] Assert and document the installed public guard's intended behavior when a
      non-browser client omits Origin.
- [x] Do not assert exact former v1 errors or response envelopes.
- [x] Run
      `npm run lint -- __tests__/web/mcp.controller.test.ts` immediately.

> note: The migrated controller suite passes 15/15. Express rejects a missing
> Host at 400 before controller dispatch; the public guards reject malformed or
> non-loopback Host/Origin at 403. Missing Origin is allowed for non-browser
> clients as documented by `@modelcontextprotocol/node`.

### 4.3 Rewrite album MCP tests

- [x] Migrate album list/call tests from raw 2025 messages to the pinned v2
      client helpers.
- [x] Retain assertions for tool order, meaningful schema constraints, service
      arguments, defaults, dry-run behavior, confinement, and result semantics.
- [x] After each individual album MCP test file edit, run exactly
      `npm run lint -- <that-modified-file>` before editing another source file.

> note: The first migration pass renamed the raw helper to `postRawMcp` but left
> three album call sites on the removed `postMcp`. Migrated
> `album-set-metadata-year.test.ts` (6/6) and the MCP block of
> `manage-albums-allow-multiple-albums.test.ts` (7/7) onto `callMcpTool` and
> `listMcpTools`. In `mcp.manage-albums-operations.test.ts` the retired
> `manage_albums_fix_tags` call now asserts a rejected protocol error instead of
> a tool-error result: under v2 an unknown tool name is a protocol error, not
> `isError` content (10/10).
>
> note: Per-file lint used `./node_modules/.bin/eslint <file>`. The `lint` npm
> script is `eslint ./src ./__tests__`, so `npm run lint -- <file>` appends the
> path to the hardcoded roots and lints all 163 files instead of one.

### 4.4 Rewrite audiobook MCP tests

- [x] Migrate audiobook list/call tests from raw 2025 messages to the pinned v2
      client helpers.
- [x] Retain assertions for tool order, meaningful schema constraints, service
      arguments, defaults, dry-run behavior, confinement, and result semantics.
- [x] After each individual audiobook MCP test file edit, run exactly
      `npm run lint -- <that-modified-file>` before editing another source file.

> note: `mcp.manage-audiobooks.test.ts` was the last raw-JSON-RPC caller and the
> only source of the 20 whole-project lint errors (`error`-typed values from the
> removed helper). Its nine call sites now use `callMcpTool`; domain-option,
> default, confinement, and invalid-input assertions are unchanged (2/2).
> Audiobook tool order stays asserted in `mcp.controller.test.ts` through
> `EXPECTED_MCP_TOOL_NAMES`.

### 4.5 Add lifecycle regression coverage

- [x] Assert repeated stateless requests use the shared handler safely without
      session identifiers.
- [x] Assert test teardown leaves no open client, socket, server, or Nest handle.
- [x] Lint each modified test source immediately with
      `npm run lint -- <modified-file>`.

> note: The stateless assertion already existed from 4.2 (`keeps repeated modern
> requests stateless`, two raw requests, both without `mcp-session-id`). Added
> `leaves no open client, socket, server, or Nest handle after teardown`: after
> `closeWebMcpTestApp` the Nest HTTP server reports `listening === false`, a
> fetch to the old base URL rejects, and the closed client lists no tools. The
> installed client resolves `{ tools: [] }` on a closed transport rather than
> rejecting, so the assertion documents that observed behavior.

## Phase 5 — Consumer assets and documentation

### 5.1 Rewrite the Bruno MCP collection

- [x] Change the MCP environment protocol value from `2025-11-25` to
      `2026-07-28`.
- [x] Remove or replace the legacy `initialize` request with modern
      `server/discover`.
- [x] Rewrite every MCP list/call body with required modern `_meta`, client
      identity, and capabilities based on installed v2 public types.
- [x] Add required protocol/method/name headers and update response scripts to
      tolerate valid JSON or SSE modern responses.
- [x] Search the entire collection and confirm no 2025 MCP fixtures or positive
      legacy assertions remain.

> note: Fixtures were derived from the installed v2 client by instrumenting
> `fetch` around a real `Client` session against the real app. Captured contract:
> headers `Accept: application/json, text/event-stream`,
> `Content-Type: application/json`, `MCP-Protocol-Version`, `MCP-Method`, plus
> `MCP-Name` on `tools/call`; body `params._meta` with
> `io.modelcontextprotocol/protocolVersion`, `.../clientInfo`, and
> `.../clientCapabilities`. Discovery is `server/discover`, not `initialize`.
> 18 request files were rewritten, `initialize.yml` became `server-discover.yml`,
> and test scripts now unwrap an SSE `data:` frame before parsing.
>
> note: One deliberate 2025 fixture remains — `legacy-initialize-rejected.yml`
> (seq 39) — asserting HTTP 400, the supported version in the body, and no
> `mcp-session-id`. It is the negative assertion Phase 6.3 requires, not a
> compatibility test.

### 5.2 Document the breaking cutover

- [x] Update `docs/mcp-server.md` with v2 packages, Node 20, current discovery,
      per-request metadata, POST-only stateless behavior, JSON/SSE negotiation,
      request guards, lifecycle, and test strategy.
- [x] State prominently that legacy 2025 clients are unsupported and consumers
      must upgrade before or with deployment.
- [x] Remove dual-era, initialization, JSON-only, or compatibility guidance.

> note: A new "Protocol and packages" section carries the split v2 packages,
> Node 20 requirement, and the breaking-cutover warning. The former
> "negotiated by `initialize`" and "Responses are JSON rather than an SSE
> stream" claims were replaced with `server/discover`, per-request `_meta`, the
> shared-handler lifecycle, and JSON/SSE negotiation.

### 5.3 Update remaining MCP configuration

- [x] Inspect `.ai/mcp/mcp.json` and other repository MCP configuration for
      assumptions about initialization, headers, response type, or protocol
      version.
- [x] Make only changes required for modern connection and document any client
      configuration that cannot express the v2 contract.
- [x] Confirm configuration does not silently opt into protocol fallback.

> note: `.ai/mcp/mcp.json` is the repository's only MCP client configuration and
> holds a single `url` (`http://localhost:3000/mcp`). It expresses no protocol
> version, initialization mode, response type, or fallback switch, so no change
> was required; `localhost` satisfies the loopback Host guard. The limitation is
> now documented in `docs/mcp-server.md`.

## Phase 6 — Final verification

### 6.1 Run residue and structure checks

- [x] Search manifest, lockfile, source, tests, documentation, and collections
      for `@modelcontextprotocol/sdk`, v1 transport imports, raw-shape
      registration, compatibility routing, legacy fallback, and `2025-11-25`.
- [x] Confirm `createMcpHandler` explicitly uses `legacy: 'reject'` and there is
      only one shared modern HTTP path.
- [x] Review changed/new files against the 300-line target and split where
      practical, linting each resulting source edit immediately.

> note: No `@modelcontextprotocol/sdk` reference survives in the manifest,
> lockfile, `src`, `__tests__`, `docs`, or `collections`; the remaining hits are
> spec prose and the unrelated `mcp-typescript-developer` skill. No v1
> transport, raw-shape registration, compatibility router, or fallback path
> exists. `2025-11-25` survives only as negative material: two controller tests,
> the `legacy-initialize-rejected` Bruno request, and the docs sentence stating
> that such clients are rejected.
>
> note: One `createMcpHandler(..., { legacy: 'reject', responseMode: 'auto' })`,
> one `toNodeHandler`, one `@Controller('mcp')` with a single `@Post()`. All
> changed files are far below 300 lines (largest: 223, no split needed).

### 6.2 Run final automated checks

- [x] Only now run whole-project `npm run lint`.
- [x] Run the focused MCP/web test suite.
- [x] Run the complete test suite.
- [x] Run the repository build/type-check command.
- [x] Resolve failures without weakening modern-only assertions; lint every
      newly modified source file immediately before rerunning final checks.

> note: Final results — whole-project `npm run lint` clean (0 problems);
> `vitest run __tests__/web` 94 passed with 13 failures, all in the four
> pre-existing macOS realpath files; full `npm test` 431 passed / 14 failed,
> exactly the Phase 1.1 baseline set (the 14th is the pre-existing
> `organize-files-album-art` assertion); `npm run build` exits 0. Every
> migration-caused failure is gone and no modern-only assertion was weakened.
>
> note: Two type errors had to be fixed first — both introduced by this
> migration and both invisible to the type-aware lint pass that 2.5 and 2.6
> relied on. `NodeIncomingMessageLike` declares `method?: string` and
> `url?: string`, which `exactOptionalPropertyTypes` refuses to accept from
> `IncomingMessage`'s `string | undefined`, so `HttpRequestWithBody` now
> requires both and is exported from `mcp-server.ts` for the controller to
> share. `resolveOrganizeSourceOptions` declared required-but-undefined
> `albumDir`/`albumDirs` parameters, which the v2 inferred input (optional
> properties) cannot satisfy; they are now optional properties.

### 6.3 Run the live modern smoke suite

- [x] Start the local web server with the supported Node runtime.
- [x] Run the complete rewritten Bruno MCP collection against `/mcp`.
- [x] Confirm modern discovery, all tool list/call requests, JSON/SSE parsing,
      Host/Origin rules, and application behavior.
- [x] Confirm a saved 2025 initialization request fails and no fallback route or
      session is created.
- [x] Stop the server cleanly and record the final verification results.

> note: `etc/` is gitignored and empty in this checkout, so the smoke run used a
> synthesized fixture root (ffmpeg-generated tagged MP3s plus a `cover.png`)
> matching the three fixture-dependent environment variables:
> `albums/2-fixed-tag-files` deliberately holds two artists under one album name
> so the multi-artist conflict request still gets its `isError` result.
>
> note: `bru run mcp -r --env local` on Node 22.22.3 — **16/16 requests, 31/31
> tests, 16/16 assertions passed**, covering `server/discover`, `tools/list`
> (all ten tools), every tool call, and `legacy-initialize-rejected` (400, the
> supported version named in the body, no `mcp-session-id`).
>
> note: Live guard checks by hand — loopback POST 200; non-loopback `Host` 403;
> non-loopback `Origin` 403; `MCP-Protocol-Version` disagreeing with
> `params._meta` 400; `GET /mcp` 405 with `Allow: POST`; no `mcp-session-id` on
> any response; `content-type: application/json` under `responseMode: 'auto'`.
> The destination root held 0 files after the run, so every dry run stayed a dry
> run. The server was stopped with SIGTERM and released port 3000.
