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

- [ ] Record the current Node/npm versions, `npm run lint`, focused MCP test,
      full test, and build results without changing source files.
- [ ] Record any pre-existing failure separately so it is not attributed to the
      migration.
- [ ] Inventory v1 imports, raw-shape registrations, `2025-11-25` fixtures,
      legacy initialization, and MCP Bruno files with `rg`.

### 1.2 Replace the package graph

- [ ] Remove `@modelcontextprotocol/sdk` from `package.json`.
- [ ] Add `@modelcontextprotocol/server@^2.0.0` and
      `@modelcontextprotocol/node@^2.0.0` to runtime dependencies.
- [ ] Add `@modelcontextprotocol/client@^2.0.0` to development dependencies.
- [ ] Declare `engines.node` as `>=20`.
- [ ] Install with npm so `package-lock.json` reflects the new graph.
- [ ] Inspect the installed public exports and type declarations for exact
      handler, Node adapter, guard, server, and client APIs before coding.
- [ ] Confirm the lockfile has no dependency on
      `@modelcontextprotocol/sdk`.

## Phase 2 — Schema and registry migration

### 2.1 Convert album MCP schemas

- [ ] Change `src/web/schemas/mcp/manage-albums.ts` to export complete Zod
      object schemas instead of raw shapes.
- [ ] Preserve field optionality, defaults, refinements, and inferred service
      input behavior.
- [ ] Run `npm run lint -- src/web/schemas/mcp/manage-albums.ts` immediately.

### 2.2 Convert audiobook MCP schemas

- [ ] Change `src/web/schemas/mcp/manage-audiobooks.ts` to export complete Zod
      object schemas instead of raw shapes.
- [ ] Preserve field optionality, defaults, refinements, and inferred service
      input behavior.
- [ ] Run
      `npm run lint -- src/web/schemas/mcp/manage-audiobooks.ts` immediately.

### 2.3 Replace v1 registry types

- [ ] Update `src/web/servers/mcp-tools/types.ts` to use public v2 server types
      and maintain the input-schema/callback relationship.
- [ ] Remove `ToolCallback`, `ZodRawShapeCompat`, and other v1 compatibility
      imports or aliases.
- [ ] Avoid `any`, package-internal imports, and broad casts.
- [ ] Run `npm run lint -- src/web/servers/mcp-tools/types.ts` immediately.

### 2.4 Replace v1 result types

- [ ] Update `src/web/servers/mcp-tools/helpers.ts` to import the result contract
      from a public v2 entry point.
- [ ] Retain the established success/error helper semantics and text JSON result
      shape.
- [ ] Run `npm run lint -- src/web/servers/mcp-tools/helpers.ts` immediately.

### 2.5 Update album tool registrations

- [ ] Update each album tool source to pass its complete object schema and use
      the typed v2 callback contract.
- [ ] Preserve the tool names, ordering, service mappings, defaults, dry-run
      behavior, confinement checks, annotations, and result helpers.
- [ ] After each individual album tool file edit, run exactly
      `npm run lint -- <that-modified-file>` before editing another source file.

### 2.6 Update audiobook tool registrations

- [ ] Update each audiobook tool source to pass its complete object schema and
      use the typed v2 callback contract.
- [ ] Preserve the tool names, ordering, service mappings, defaults, dry-run
      behavior, confinement checks, annotations, and result helpers.
- [ ] After each individual audiobook tool file edit, run exactly
      `npm run lint -- <that-modified-file>` before editing another source file.

## Phase 3 — Strict modern HTTP server

### 3.1 Build the v2 server factory

- [ ] Refactor `src/web/servers/mcp-server.ts` so one composition function
      creates and configures a fresh v2 `McpServer` with all ten tools.
- [ ] Construct one shared `createMcpHandler` with `legacy: 'reject'`.
- [ ] Keep the modern response mode at `auto` behavior so clients can receive
      JSON or SSE as v2 requires.
- [ ] Do not import or construct `StreamableHTTPServerTransport` or
      `NodeStreamableHTTPServerTransport`.
- [ ] Run `npm run lint -- src/web/servers/mcp-server.ts` immediately.

### 3.2 Add the public Node adapter and lifecycle

- [ ] Adapt the shared handler with `toNodeHandler` from the public Node package.
- [ ] Pass the Nest-parsed body as the adapter's parsed-body argument.
- [ ] Implement shutdown ownership and close the shared handler once during
      module destruction.
- [ ] Verify the implementation does not re-read the consumed request stream or
      close per-request objects manually.
- [ ] If these changes require a separate adapter source file, lint that file
      immediately after creating it and keep it below 300 lines.

### 3.3 Harden the controller boundary

- [ ] Update `src/web/controllers/mcp.controller.ts` to validate Host and Origin
      before dispatch, using public Node guard helpers where applicable.
- [ ] Keep POST as the only dispatch method and return 405 with `Allow: POST`
      for GET and DELETE.
- [ ] Hand response ownership to the Node adapter exactly once.
- [ ] Do not inspect request bodies to choose a protocol era.
- [ ] Run `npm run lint -- src/web/controllers/mcp.controller.ts` immediately.

### 3.4 Update dependency injection if required

- [ ] Update only the necessary web module/provider files for the new handler
      ownership and lifecycle.
- [ ] After each individual source file edit, run exactly
      `npm run lint -- <that-modified-file>` before continuing.
- [ ] Confirm no provider creates a handler or transport for each request.

## Phase 4 — Modern-only automated tests

### 4.1 Replace the raw legacy positive helper

- [ ] Refactor `src/web/mcp-test-helpers.ts` around the official v2 `Client` and
      HTTP client transport connected to the real ephemeral Nest endpoint.
- [ ] Pin `2026-07-28`; do not enable automatic or legacy fallback negotiation.
- [ ] Provide typed list/call helpers and deterministic client-then-app teardown.
- [ ] Retain a small raw HTTP helper only for negative transport/security cases.
- [ ] Remove legacy initialization and 2025 message builders.
- [ ] Run `npm run lint -- src/web/mcp-test-helpers.ts` immediately.

### 4.2 Rewrite controller protocol coverage

- [ ] Update `src/web/controllers/mcp.controller.test.ts` to prove modern
      discovery/list/call behavior through the official client.
- [ ] Add raw negative coverage for a 2025 `initialize`, protocol metadata/header
      mismatch, malformed input, missing/malformed/non-loopback Host,
      malformed/non-loopback Origin, GET, DELETE, and absent sessions.
- [ ] Assert and document the installed public guard's intended behavior when a
      non-browser client omits Origin.
- [ ] Do not assert exact former v1 errors or response envelopes.
- [ ] Run
      `npm run lint -- src/web/controllers/mcp.controller.test.ts` immediately.

### 4.3 Rewrite album MCP tests

- [ ] Migrate album list/call tests from raw 2025 messages to the pinned v2
      client helpers.
- [ ] Retain assertions for tool order, meaningful schema constraints, service
      arguments, defaults, dry-run behavior, confinement, and result semantics.
- [ ] After each individual album MCP test file edit, run exactly
      `npm run lint -- <that-modified-file>` before editing another source file.

### 4.4 Rewrite audiobook MCP tests

- [ ] Migrate audiobook list/call tests from raw 2025 messages to the pinned v2
      client helpers.
- [ ] Retain assertions for tool order, meaningful schema constraints, service
      arguments, defaults, dry-run behavior, confinement, and result semantics.
- [ ] After each individual audiobook MCP test file edit, run exactly
      `npm run lint -- <that-modified-file>` before editing another source file.

### 4.5 Add lifecycle regression coverage

- [ ] Assert repeated stateless requests use the shared handler safely without
      session identifiers.
- [ ] Assert test teardown leaves no open client, socket, server, or Nest handle.
- [ ] Lint each modified test source immediately with
      `npm run lint -- <modified-file>`.

## Phase 5 — Consumer assets and documentation

### 5.1 Rewrite the Bruno MCP collection

- [ ] Change the MCP environment protocol value from `2025-11-25` to
      `2026-07-28`.
- [ ] Remove or replace the legacy `initialize` request with modern
      `server/discover`.
- [ ] Rewrite every MCP list/call body with required modern `_meta`, client
      identity, and capabilities based on installed v2 public types.
- [ ] Add required protocol/method/name headers and update response scripts to
      tolerate valid JSON or SSE modern responses.
- [ ] Search the entire collection and confirm no 2025 MCP fixtures or positive
      legacy assertions remain.

### 5.2 Document the breaking cutover

- [ ] Update `docs/mcp-server.md` with v2 packages, Node 20, current discovery,
      per-request metadata, POST-only stateless behavior, JSON/SSE negotiation,
      request guards, lifecycle, and test strategy.
- [ ] State prominently that legacy 2025 clients are unsupported and consumers
      must upgrade before or with deployment.
- [ ] Remove dual-era, initialization, JSON-only, or compatibility guidance.

### 5.3 Update remaining MCP configuration

- [ ] Inspect `.ai/mcp/mcp.json` and other repository MCP configuration for
      assumptions about initialization, headers, response type, or protocol
      version.
- [ ] Make only changes required for modern connection and document any client
      configuration that cannot express the v2 contract.
- [ ] Confirm configuration does not silently opt into protocol fallback.

## Phase 6 — Final verification

### 6.1 Run residue and structure checks

- [ ] Search manifest, lockfile, source, tests, documentation, and collections
      for `@modelcontextprotocol/sdk`, v1 transport imports, raw-shape
      registration, compatibility routing, legacy fallback, and `2025-11-25`.
- [ ] Confirm `createMcpHandler` explicitly uses `legacy: 'reject'` and there is
      only one shared modern HTTP path.
- [ ] Review changed/new files against the 300-line target and split where
      practical, linting each resulting source edit immediately.

### 6.2 Run final automated checks

- [ ] Only now run whole-project `npm run lint`.
- [ ] Run the focused MCP/web test suite.
- [ ] Run the complete test suite.
- [ ] Run the repository build/type-check command.
- [ ] Resolve failures without weakening modern-only assertions; lint every
      newly modified source file immediately before rerunning final checks.

### 6.3 Run the live modern smoke suite

- [ ] Start the local web server with the supported Node runtime.
- [ ] Run the complete rewritten Bruno MCP collection against `/mcp`.
- [ ] Confirm modern discovery, all tool list/call requests, JSON/SSE parsing,
      Host/Origin rules, and application behavior.
- [ ] Confirm a saved 2025 initialization request fails and no fallback route or
      session is created.
- [ ] Stop the server cleanly and record the final verification results.
