# Requirements — Clean-break migration to MCP TypeScript SDK v2

## Background

Harmonia Aquila currently implements its HTTP MCP endpoint with
`@modelcontextprotocol/sdk` v1, raw Zod shapes, v1 compatibility types, and
2025-era request fixtures. MCP TypeScript SDK v2 splits the supported public
API across `@modelcontextprotocol/server`, `@modelcontextprotocol/node`, and
`@modelcontextprotocol/client`, targets the `2026-07-28` protocol, and uses a
different stateless HTTP lifecycle.

This migration is an intentional forward-only cutover. Existing MCP clients,
saved requests, response parsers, and integrations are not guaranteed to keep
working. Consumers must upgrade to the current protocol at the same time as
the server.

## Goal

Replace `@modelcontextprotocol/sdk` with the public v2 packages and expose one
modern, stateless, POST-only `/mcp` endpoint for protocol version `2026-07-28`.
Remove rather than preserve the legacy protocol path, and update all repository
tests, documentation, and live request assets to the new contract.

## Scope

### In scope

- Replace the v1 SDK dependency and imports with public v2 packages.
- Require Node.js 20 or newer.
- Convert tool input registration from raw Zod shapes to Zod object schemas.
- Replace v1 registry types with public v2 server types.
- Build one strict modern handler with the Node HTTP adapter.
- Reject legacy negotiation and 2025-era `initialize` traffic.
- Preserve the ten existing tool names and domain operations as application
  behavior, without promising v1 wire compatibility.
- Add Host and Origin validation around the public v2 handler.
- Rewrite MCP unit/integration tests around the official v2 client.
- Rewrite the Bruno MCP collection for the `2026-07-28` request contract.
- Update MCP documentation with the cutover and client upgrade requirement.

### Out of scope

- Compatibility shims, dual-era routing, or support for 2025 protocol clients.
- `NodeStreamableHTTPServerTransport` or any other v1-style fallback transport.
- Sessionful HTTP, resumability, stdio, OAuth, or remote internet exposure.
- Adding, renaming, or removing domain tools.
- Redesigning domain service APIs or tool business logic.
- Adding output schemas or changing the existing text JSON result convention.
- Importing from v2 package-internal paths.

## Functional requirements

- **FR-1 — Dependency replacement** `package.json` MUST remove
  `@modelcontextprotocol/sdk` and add compatible `^2.0.0` versions of
  `@modelcontextprotocol/server` and `@modelcontextprotocol/node` as runtime
  dependencies. It MUST add `@modelcontextprotocol/client` as a development
  dependency for protocol-level tests.
- **FR-2 — Runtime floor** `package.json` MUST declare `engines.node` as
  `>=20`, and the lockfile MUST reflect only the intended v2 package graph.
- **FR-3 — Public imports only** Source and tests MUST import only public entry
  points from the v2 packages. No source, test, documentation, or lockfile
  reference to `@modelcontextprotocol/sdk` may remain.
- **FR-4 — Modern-only protocol** The endpoint MUST use
  `createMcpHandler(factory, { legacy: 'reject' })`. It MUST NOT detect,
  translate, route, or serve 2025-era requests. A legacy `initialize` request
  MUST fail rather than silently negotiate a compatibility mode.
- **FR-5 — Stateless lifecycle** The modern handler MUST create a fresh
  `McpServer` from the factory for each accepted request. The shared handler
  MUST be constructed once, reused by the Nest controller, and closed during
  application shutdown.
- **FR-6 — Node HTTP integration** Nest MUST adapt the Fetch-style handler with
  public APIs from `@modelcontextprotocol/node` and pass Nest's parsed request
  body to the Node adapter. The application MUST NOT re-read an already
  consumed request stream.
- **FR-7 — HTTP surface** `/mcp` MUST accept modern MCP traffic only through
  `POST`. `GET` and `DELETE` MUST return method-not-allowed responses. The
  endpoint MUST remain stateless and MUST NOT issue or require an MCP session
  identifier.
- **FR-8 — Response negotiation** The handler MUST use the v2 modern response
  policy that can return JSON for ordinary calls and SSE when a request emits
  notifications. Clients and tests MUST advertise and accept both media types;
  the server MUST NOT force the old JSON-only behavior.
- **FR-9 — Schema migration** Every registered tool input MUST be a complete
  Zod object schema. The registry MUST NOT pass raw Zod shapes to
  `registerTool`.
- **FR-10 — Registry typing** The tool registry MUST use public v2 callback,
  schema, annotation, and result types. Registration helpers MUST preserve the
  relationship between each tool's input schema and callback arguments without
  using `any` or broad unsafe casts.
- **FR-11 — Application behavior** The modern server MUST expose the existing
  ten tool names in deterministic order and retain their current domain
  operations, defaults, dry-run behavior, path confinement, annotations, and
  successful text JSON payloads. This requirement does not guarantee identical
  discovery envelopes, protocol errors, headers, serialization, or other v1
  wire behavior.
- **FR-12 — Request security** Before dispatch, the controller MUST validate
  both `Host` and `Origin` for the documented loopback development deployment.
  A missing or malformed Host and any malformed or non-loopback Origin MUST be
  rejected. Because non-browser clients may omit Origin, missing-Origin behavior
  MUST follow the public v2 guard contract and be documented explicitly. The
  implementation MUST use public v2 Node guard helpers where available.
- **FR-13 — Modern protocol tests** Protocol integration tests MUST use the
  official v2 `Client` and pin `2026-07-28`; they MUST NOT enable automatic
  fallback to an older protocol. Tests MUST cover discovery/list/call against
  the real ephemeral Nest HTTP endpoint.
- **FR-14 — Negative legacy coverage** Tests MUST prove that a 2025-era
  `initialize` request is not accepted. No positive legacy initialization,
  list, call, response-shape, or session behavior may remain in the suite.
- **FR-15 — Modern live assets** All MCP Bruno requests and environment values
  MUST target `2026-07-28`. The old initialize request MUST be removed or
  replaced with modern discovery, and each request MUST carry the headers and
  per-request metadata required by the current protocol.
- **FR-16 — Documentation** `docs/mcp-server.md` MUST describe the package
  split, Node floor, POST-only modern lifecycle, JSON/SSE negotiation, security
  checks, shutdown behavior, unsupported legacy clients, and the required
  consumer cutover.

## Non-functional requirements

- **NFR-1 — Lint after every source code file modification** After every source
  code file modification, run exactly `npm run lint -- <modified-file>` before
  modifying the next source code file.
- **NFR-2 — No npx** The implementation MUST NOT use `npx`; it MUST use npm
  scripts or binaries already installed in `node_modules/.bin`.
- **NFR-3 — Final verification only after edits** Whole-project lint and the
  full test suite MUST run only after all planned source edits and per-file
  lint checks are complete.
- **NFR-4 — File size** New and materially changed files SHOULD remain at or
  below 300 lines. Split composition, adapters, fixtures, or tests when a file
  would exceed that target.
- **NFR-5 — Type safety** Production and test code MUST compile under the
  repository's strict TypeScript configuration without `any`, internal package
  imports, or unverified protocol payload casts.
- **NFR-6 — Forward-only contract** Acceptance criteria MUST be based on the
  `2026-07-28` protocol and v2 public APIs. Differences from the former v1 wire
  contract are allowed unless they violate an application behavior explicitly
  retained by FR-11.
- **NFR-7 — Deterministic teardown** Tests and production shutdown MUST close
  clients, handlers, servers, and Nest applications without leaked sockets or
  open handles.

## Acceptance criteria

1. The manifest and lockfile contain the intended v2 server, Node, and client
   packages and contain no `@modelcontextprotocol/sdk` dependency.
2. Repository searches find no v1 SDK imports, raw-shape tool registrations,
   legacy transport, compatibility router, or 2025 protocol fixtures.
3. A v2 client pinned to `2026-07-28` can discover the server, list all ten
   tools, and call representative album and audiobook tools through `/mcp`.
4. A 2025-era `initialize` request is rejected and cannot activate a fallback
   path.
5. Tool-level tests retain the domain semantics specified by FR-11 while
   asserting modern protocol results instead of v1 envelopes.
6. Host/Origin, protocol-header mismatch, malformed request, and unsupported
   method tests pass through the real HTTP endpoint.
7. The rewritten Bruno MCP collection passes against a running server using
   only `2026-07-28` requests.
8. Per-file lint evidence, final whole-project lint, focused MCP tests, the full
   test suite, and TypeScript compilation all pass.
