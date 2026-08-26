# SDK v1 and 2025-era maintenance

Read this reference when a project imports the monolithic
`@modelcontextprotocol/sdk` package, intentionally implements a 2025 protocol,
or must preserve an existing client contract. Treat these conventions as
maintenance guidance, not greenfield defaults.

## Preserve the installed contract

- Inspect the exact installed v1 SDK, Zod compatibility layer, Node engine,
  transport options, and protocol revision. Nearby v1 releases differ.
- Preserve the repository's package manager, module format, JSON/text response
  shape, tool order, and handshake unless migration is requested.
- Raw Zod shapes and `ZodRawShapeCompat` may be necessary for v1 callback
  inference. Do not copy them into v2, where `z.object(...)` is preferred.
- Keep v1-specific casts narrowly documented. Do not generalize them into
  helpers that suppress unrelated type errors.

If migration is requested, follow the official
[v1 to v2 migration guide](https://github.com/modelcontextprotocol/typescript-sdk/blob/main/docs/migration/upgrade-to-v2.md),
review every codemod change, inspect workspace manifests, and test behavior—not
just compilation.

## Make the legacy HTTP lifecycle explicit

For stateless 2025 Streamable HTTP:

1. Create a fresh `McpServer` and transport for every request.
2. Set `sessionIdGenerator: undefined` explicitly rather than depending on a
   transport default.
3. Connect, handle the request, and close the server/transport in `finally`.
4. Define deliberate POST, GET, and DELETE behavior. Reject unsupported methods
   consistently and test the absence of session headers.
5. Choose JSON response mode versus SSE deliberately.

For sessionful 2025 Streamable HTTP:

1. Create a cryptographically unpredictable session ID.
2. Retain exactly one transport/server per active session.
3. Route POST, GET, and DELETE by the session header.
4. Authenticate and authorize every request, including requests for an existing
   session.
5. Define expiry, disconnect cleanup, restart behavior, event storage/resume,
   and resource limits.

Never reuse one stateless transport across unrelated requests. Never create a
new transport for each request inside an established session.

Validate Host and Origin and bind to loopback by default. The transport's
protocol handling does not replace application security, body limits, rate
limits, timeouts, cancellation, or authorization.

## Preserve tool behavior without preserving avoidable gaps

- Continue using native MCP value types and describe model-visible fields.
- A write-capable tool remains `readOnlyHint: false` even if dry-run is its
  default. Add other annotations only when the installed protocol/SDK supports
  and advertises them correctly.
- Preserve established text-encoded JSON if clients parse it. Introduce
  `outputSchema` and `structuredContent` only as a deliberate compatibility
  change with client tests.
- High-level v1 tool registration catches callback and validation exceptions
  into `isError: true` results. Test `isError`; do not assume HTTP or JSON-RPC
  failure. Sanitize unexpected exception messages before they reach clients.

## Test the legacy handshake and lifecycle

Use the official v1 client when practical. Raw JSON-RPC integration tests should
cover:

- `initialize`, the negotiated protocol version, and initialized notification.
- Deterministic `tools/list` and schema metadata.
- `tools/call` success, invalid input, expected domain error, unexpected-error
  redaction, and no-side-effect failures.
- Required protocol/session headers after initialization.
- Stateless versus sessionful GET/DELETE behavior.
- Unsupported methods, malformed requests, Origin/Host/auth rejection, cleanup,
  and built-artifact behavior.

Keep test helpers capable of representing both `result` and `error`; do not
model every JSON-RPC response as a success. Parse text content only when that is
the public compatibility contract, and expose `isError` to assertions.
