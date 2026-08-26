# Dual-era MCP compatibility

Read this reference only when requirements explicitly include modern
`2026-07-28` clients plus 2025-era clients, or when migrating without a flag day.
Compatibility expands the transport, security, and test surface; do not add it
speculatively.

## Define the compatibility matrix

Record the supported behavior before implementation:

| Concern | Modern `2026-07-28` | Legacy stateless 2025 | Legacy sessionful 2025 |
| --- | --- | --- | --- |
| Startup | Per-request metadata; no initialization handshake | `initialize` negotiation | `initialize` negotiation |
| HTTP lifecycle | One POST per message; no protocol session | Fresh server/transport per POST | Retained server/transport keyed by session |
| HTTP methods | POST | Usually POST; explicit GET/DELETE rejection | POST plus GET/DELETE as required by the transport |
| Cancellation | Close the per-request response stream | Legacy cancellation notification/transport behavior | Legacy cancellation notification/transport behavior |
| Discovery | Modern discovery/version behavior | Initialized `tools/list` | Initialized `tools/list` |

Confirm the exact matrix in the current specification and installed SDK. Keep
application version and protocol revision separate even if both live in one
configuration module.

## Prefer the v2 compatibility handler

Current v2 `createMcpHandler(factory)` can serve modern requests and provides a
stateless fallback for 2025-era clients. Inspect and configure its `legacy`
behavior instead of hand-rolling two protocol stacks. Use a custom session
manager only when sessionful legacy behavior is an explicit requirement.

The factory creates request-scoped server instances. Keep shared connection
pools outside it, pass request authentication/context inward, and close the
handler on shutdown.

Do not assume one response mode behaves identically across eras. In modern mode,
forcing JSON drops mid-call notifications; legacy streaming/JSON behavior is
transport- and SDK-version-specific. Exercise every supported combination.

See the official [2026 support guide](https://github.com/modelcontextprotocol/typescript-sdk/blob/main/docs/migration/support-2026-07-28.md)
and [HTTP serving guide](https://github.com/modelcontextprotocol/typescript-sdk/blob/main/docs/serving/http.md).

## Keep contracts compatible deliberately

- Register one deterministic tool registry unless an era genuinely requires a
  different capability. Document any filtered tools.
- Prefer object-shaped structured result envelopes when clients across eras
  consume the same tool. If using non-object structured values, verify the
  high-level SDK's legacy projection and advertised output schema.
- Preserve concise text content for clients that do not consume
  `structuredContent`.
- Test schemas as observed by each client era; do not compare only source Zod
  definitions.
- Treat tool annotations as static hints in every era. Authorization remains
  server-side.

## Validate protocol metadata and security

Modern HTTP uses per-request routing/version metadata, including the protocol
version and applicable method/name headers plus corresponding body metadata.
Header and body values must agree. Legacy clients negotiate during
initialization and may use session headers afterward.

Use the SDK for encoding. Raw middleware must preserve relevant headers. Test:

- Missing, malformed, unsupported, and mismatched protocol metadata.
- Host and Origin validation before dispatch.
- Authentication and authorization in both modern and fallback paths.
- Session fixation, guessing, expiry, and cleanup when legacy sessions exist.
- Identical limits, redaction, audit correlation, and cancellation propagation
  across both paths.

Never put secrets or personal data into routing headers or reflect untrusted
header values into tool descriptions or results.

## Required test matrix

For each supported era, use an official client for discovery and invocation and
raw HTTP only where exact wire behavior matters. Cover:

1. Connection/version negotiation and deterministic discovery.
2. Successful structured and text results.
3. Invalid input and expected `isError: true` results.
4. Unexpected-error redaction and server-side correlation.
5. Authentication, authorization, Host/Origin, and limits.
6. Cancellation, timeout, concurrency/backpressure, and shutdown.
7. Stateless or sessionful lifecycle invariants.
8. Built deployment behavior through the actual adapter or spawned process.

An in-memory transport that implements only the 2025 lifecycle is not evidence
that modern Streamable HTTP works. For v2 HTTP tests, connect a
`StreamableHTTPClientTransport` whose fetch implementation calls the real
`createMcpHandler(...).fetch` function.
