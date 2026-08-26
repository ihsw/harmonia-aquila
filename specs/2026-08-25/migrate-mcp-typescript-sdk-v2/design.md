# Design — Clean-break migration to MCP TypeScript SDK v2

## Summary

The migration replaces the v1 SDK with the public v2 server, Node adapter, and
test client packages. The web application will expose a single strict modern
handler for protocol `2026-07-28`. There is no protocol sniffing, legacy
transport, compatibility fallback, or guarantee that v1 request/response
behavior survives the cutover.

The ten domain tools remain recognizable at the application layer so this work
does not become a domain redesign. Their transport envelope, discovery flow,
errors, headers, and response media type are governed by v2.

## Current-state findings

- `package.json` depends on `@modelcontextprotocol/sdk@^1.29.0` and does not
  declare a Node engine floor.
- `src/web/servers/mcp-server.ts` constructs a v1 `McpServer` and
  `StreamableHTTPServerTransport` for every POST.
- `src/web/servers/mcp-tools/types.ts` imports v1 callback, raw-shape, and
  annotation types.
- `src/web/servers/mcp-tools/helpers.ts` imports the v1 result type.
- Tool schemas under `src/web/schemas/mcp/` export raw Zod shapes rather than
  complete object schemas.
- MCP tests and Bruno requests model the `2025-11-25` initialization workflow.
- The controller validates Origin but not Host, implements POST and GET only,
  and assumes JSON responses.

## Dependency and runtime boundary

Runtime dependencies:

- `@modelcontextprotocol/server@^2.0.0`
- `@modelcontextprotocol/node@^2.0.0`

Development dependency:

- `@modelcontextprotocol/client@^2.0.0`

Remove `@modelcontextprotocol/sdk` completely and declare Node `>=20`. Imports
must come from package root exports. Do not import `core` internals or recreate
private protocol types locally.

The separate client package is test-only. Production does not need a client to
serve requests.

## Tool schema and registry design

### Complete Zod object schemas

Change each schema module to export `z.object({...})` values. Tool modules pass
those complete schemas directly to `registerTool`. This matches the v2 public
contract and allows callback arguments to be inferred from the registered
schema.

Shared fragments should stay in their existing schema modules where possible.
Avoid exporting both a raw shape and an object form unless a non-MCP consumer
demonstrably needs the raw shape.

### Typed registry

Replace the v1 compatibility aliases in `mcp-tools/types.ts` with a v2 registry
entry derived from public `McpServer.registerTool` types. A registry entry owns:

- the stable tool name;
- title, description, input schema, and annotations;
- a callback whose input follows that schema; and
- the existing `CallToolResult`-compatible result.

Prefer a small generic helper that closes over one entry and registers it. Do
not erase the schema/callback relationship by collecting unrelated generics in
an array typed with `any`. If v2's public types cannot express a heterogeneous
array directly, use a public-type-based registration function and keep the
single narrow type boundary documented and compile-time tested.

### Application contract retained

Keep the current ten names and order:

1. `manage_albums_list`
2. `manage_albums_summarize_source_dir`
3. `manage_albums_validate`
4. `manage_albums_organize_files`
5. `manage_audiobooks_validate`
6. `manage_audiobooks_crawl`
7. `manage_audiobooks_copy_and_rename`
8. `manage_audiobooks_convert_file`
9. `manage_audiobooks_merge`
10. `manage_audiobooks_set_metadata`

Retain current service calls, default values, dry-run safety, path confinement,
annotations, tool error semantics, and text JSON success payloads. This is a
bounded application invariant, not a backward-compatibility promise. Exact v1
discovery schemas, envelopes, headers, status codes, error text, or parsers are
not acceptance targets.

Output schemas and `structuredContent` are useful future v2 improvements but
are excluded here to keep the dependency/protocol cutover independently
reviewable.

## Modern HTTP architecture

### Request flow

```text
POST /mcp
  -> Nest controller
  -> Host and Origin validation
  -> toNodeHandler(shared modern handler)
  -> createMcpHandler server factory
  -> fresh McpServer for this request
  -> tool registry and domain service
  -> JSON or SSE modern response
```

No branch in this flow recognizes legacy initialization or creates a legacy
transport.

### Handler ownership

The MCP web server provider owns one handler created during provider
construction:

```ts
createMcpHandler(
  () => createConfiguredMcpServer(),
  { legacy: 'reject' },
);
```

The handler is reusable, while its factory creates a fresh configured
`McpServer` for each accepted stateless request. The provider adapts it once
with `toNodeHandler` from `@modelcontextprotocol/node` and exposes a narrow
method to the controller.

Do not set `legacy: 'stateless'`, build an `isLegacyRequest` predicate, or
instantiate `NodeStreamableHTTPServerTransport`. A 2025 initialization request
must reach the strict handler and fail as unsupported.

Leave the modern response mode at its v2 `auto` behavior unless installed v2
types require the equivalent explicit option. Ordinary tool calls can return
JSON; calls that emit notifications can use SSE. Request assets and tests must
accept both instead of forcing the former JSON-only convention.

### Nest and Node bridge

Nest has already parsed the JSON body. Call the Node adapter with the incoming
request, response, and parsed `request.body` so it does not attempt to consume
the stream again. The adapter owns the response after dispatch; the controller
must not write a second response.

The provider implements `OnModuleDestroy` and closes the shared v2 handler.
Test teardown closes the client before closing the Nest application.

### HTTP methods

- `POST /mcp`: validate and dispatch current-protocol requests.
- `GET /mcp`: return 405 with `Allow: POST`.
- `DELETE /mcp`: return 405 with `Allow: POST`.

There is no session identifier and therefore no session deletion lifecycle.

## Security boundary

Validate both Host and Origin before the v2 handler receives a request.

- Accept documented loopback hosts and the configured local port.
- Accept a missing Origin only if the public v2 guard's documented server-to-
  server behavior allows it; otherwise require a loopback Origin.
- Reject malformed headers, non-loopback hosts, and non-loopback origins.
- Use public helpers from `@modelcontextprotocol/node` where available and add
  only the small Nest-specific wrapper needed to supply configuration.

The implementation must confirm the installed helper signatures rather than
copying internal examples. This boundary is suitable for local development;
remote exposure and authentication require a separate design.

## Protocol test design

### Official client as the positive path

Refactor `src/web/mcp-test-helpers.ts` to create an ephemeral Nest application,
connect the official v2 `Client` through its HTTP client transport, and pin
protocol `2026-07-28`. Do not use automatic negotiation because it could mask a
fallback regression.

Expose focused test helpers for `listTools` and `callTool`. Rewrite the existing
MCP test files to use those helpers instead of constructing raw 2025 JSON-RPC
messages. The tests continue to verify tool order, schemas at the meaningful
application level, service mappings, defaults, dry-run behavior, and errors.

### Raw HTTP as the negative path

Keep a small raw HTTP helper only where transport-level control is required.
Cover:

- a 2025-era `initialize` request is rejected;
- a protocol header/body metadata mismatch is rejected;
- malformed modern payloads are rejected;
- unsafe or malformed Host and Origin headers are rejected;
- GET and DELETE return 405; and
- modern clients are not assigned session identifiers.

Do not assert exact v1 error envelopes or add a compatibility client.

## Bruno collection migration

The Bruno collection becomes a modern live smoke suite, not a legacy
compatibility suite.

- Set `mcpProtocolVersion` to `2026-07-28`.
- Replace the initialization request with `server/discover`.
- Add the current protocol, method, and request-name headers required by v2.
- Add required per-request `_meta`, client identity, and capability fields.
- Update list and call response scripts for modern JSON/SSE handling.
- Remove all 2025 request bodies, environment values, and assertions.

Build the exact request fixtures from the installed official v2 types and the
current protocol documentation during implementation. Validate the entire
collection against a running local server after automated tests pass.

## Documentation changes

Update `docs/mcp-server.md` to say explicitly that deployment is a coordinated,
breaking cutover. Document:

- the three v2 packages and Node 20 floor;
- current-protocol discovery and per-request metadata;
- POST-only, stateless behavior and possible JSON/SSE responses;
- Host/Origin rules and local-only security boundary;
- handler shutdown ownership;
- removal of 2025 initialization and legacy clients; and
- the requirement for consumers to upgrade before or with the server.

## Implementation sequence

1. Capture a baseline, then replace dependencies and declare the runtime floor.
2. Convert schemas and registry typing, linting each modified source file
   immediately.
3. Replace the v1 transport with the strict shared modern handler and Node
   adapter; add lifecycle and request security.
4. Rewrite automated tests for the pinned current protocol and delete positive
   legacy fixtures.
5. Rewrite documentation and Bruno live requests for the coordinated cutover.
6. Run final lint, focused tests, full tests, type checking, repository residue
   searches, and the live smoke suite.

## Risks and mitigations

| Risk | Impact | Mitigation |
| --- | --- | --- |
| Existing consumers still send `initialize` | High | Announce a breaking cutover, require coordinated client upgrades, and test explicit rejection. |
| Default v2 fallback accidentally serves legacy traffic | High | Set `legacy: 'reject'` explicitly and search for fallback transports or routers. |
| Nest body parsing consumes the stream before the adapter | High | Pass `request.body` as the Node adapter's parsed-body argument and test through real HTTP. |
| JSON-only clients fail when v2 selects SSE | High | Advertise both media types, update parsers, and document `auto` response behavior. |
| Protocol tests pass through unintended negotiation | High | Pin the official client to `2026-07-28` and add a negative 2025 request. |
| Host validation trusts a spoofed target | High | Validate Host and Origin before dispatch and exercise malformed/non-loopback cases. |
| Heterogeneous registry typing loses callback safety | Medium | Preserve schema/callback closure in a generic helper and prohibit broad casts. |
| Bruno fixtures drift from official protocol types | Medium | Derive fixtures from installed v2 definitions and run them against the real server. |
| The change expands into a tool-contract redesign | Medium | Retain bounded application semantics and defer output schemas/structured content. |

## Verification strategy

During edits, run `npm run lint -- <modified-file>` immediately after every
source modification. Never use `npx`.

After all edits:

```sh
npm run lint
npm test -- src/web
npm test
npm run build
```

Also search the manifest, lockfile, source, tests, documentation, and collection
for the removed v1 package, legacy transports, compatibility routing, and
`2025-11-25`. Start the server and run the full Bruno MCP collection as the
final modern-protocol smoke test.
