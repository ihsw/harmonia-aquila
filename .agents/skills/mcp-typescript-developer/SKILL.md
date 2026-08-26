---
name: mcp-typescript-developer
description: Design, implement, migrate, and test TypeScript MCP servers and tools across current and legacy protocol eras. Use for SDK selection, tool contracts, HTTP or stdio lifecycle, security, structured results, error semantics, discovery, and protocol-level tests.
---

# MCP TypeScript Developer

Build MCP boundaries as thin, typed adapters around independently testable
domain operations. Select the SDK line and protocol era before choosing APIs:
the v1 and v2 TypeScript SDKs have materially different packages, schemas,
HTTP lifecycles, and test handshakes.

## 1. Select the SDK and protocol era first

Inspect `package.json`, the lockfile, actual imports, installed package types,
protocol documentation, and client compatibility requirements. Do not infer the
era from a nearby example or code from memory.

| Situation | Default decision | Required reference |
| --- | --- | --- |
| Greenfield server without legacy-client requirements | Use the current stable SDK and protocol; currently SDK v2 and protocol `2026-07-28` | Read [references/sdk-v2-greenfield.md](references/sdk-v2-greenfield.md) |
| Existing `@modelcontextprotocol/sdk` v1 server or a 2025-era contract | Preserve the established contract unless migration is requested | Read [references/sdk-v1-legacy.md](references/sdk-v1-legacy.md) |
| Explicit modern-plus-legacy support or migration | Define an era matrix before implementation | Read [references/dual-era-compatibility.md](references/dual-era-compatibility.md) and the applicable SDK reference |

Confirm these defaults against the installed SDK and official documentation at
task time. Never introduce a protocol or SDK migration as incidental cleanup.

## 2. Audit the complete boundary

Before changing code:

1. Trace endpoint or process entrypoint → transport → server factory and
   lifecycle → registry → schema → handler → domain operation → result/error.
2. Record tool names, deterministic order, descriptions, annotations, input and
   output schemas, result shape, protocol versions, headers, and write defaults.
3. Inspect TypeScript, build, lint, test, dependency-injection, routing, client,
   and deployment configuration.
4. Find discovery, invocation, invalid-input, error, authorization, lifecycle,
   and built-artifact tests.
5. Identify configuration that is implicit or duplicated: Node engine, server
   identity/version, supported protocol eras, bind address, authentication,
   body limits, timeouts, concurrency, response mode, and shutdown.
6. Preserve unrelated worktree changes and avoid dependency churn beyond the
   requested work.

Local types are authoritative for maintenance work. Official stable SDK and
protocol documentation are authoritative when selecting a greenfield design.

## 3. Keep four boundaries distinct

1. **Transport host** owns HTTP/stdio integration, Host and Origin checks,
   authentication, authorization, request limits, lifecycle, and shutdown.
2. **Server composition** creates the server identity/capabilities and registers
   tools in deterministic order. Keep shared pools outside per-request factories.
3. **Tool adapters** validate MCP-native inputs, resolve server-controlled
   resources, invoke one domain operation, and encode the MCP result.
4. **Domain operations** contain business logic and know nothing about MCP,
   JSON-RPC, transport framing, or console output.

Export stable tool-name constants. Use a small dependency context rather than
importing mutable application singletons into callbacks. Preserve per-tool
schema inference until the registry boundary; erase types only where a
heterogeneous deterministic registry requires it.

## 4. Treat tools as public contracts

For every tool:

- Use a stable, valid name and a concise title and description.
- Use native schema types, not CLI string encodings. Constrain closed sets,
  lengths, counts, numeric bounds, and mutually dependent fields.
- Describe each non-obvious property. Property descriptions are model-facing
  documentation, not decoration.
- Make optionality and defaults explicit. Reject malformed input before side
  effects or domain invocation.
- Resolve paths, IDs, tenant scope, credentials, and other server-controlled
  resources before invoking the domain. Do not accept arbitrary roots merely
  for convenience.
- Prefer `outputSchema` plus `structuredContent` for new tools, with concise
  text content as a compatibility and human-readable fallback. Preserve an
  established text-only contract only when compatibility requires it.
- Define all applicable annotations: `readOnlyHint`, `destructiveHint`,
  `idempotentHint`, and `openWorldHint`. They are advisory metadata, never
  authorization controls.
- Describe the maximum capability across valid inputs. A tool that defaults to
  dry-run but can write when `execute: true` is not read-only.

If legacy clients are supported, test how output schemas and non-object
structured values are projected for that era rather than assuming identical
wire shapes.

## 5. Make error channels explicit

Distinguish tool execution errors from request/transport protocol errors.

- Return an actionable `isError: true` tool result for expected, recoverable
  domain failures.
- High-level SDK tool registration catches most callback throws and converts
  them to `isError: true`, commonly using the thrown message. Therefore catch
  unexpected exceptions at an appropriate boundary, log full diagnostics with
  a correlation ID, and return a sanitized model-facing message.
- Do not throw a protocol-error class from a high-level tool callback expecting
  a JSON-RPC error response; verify the installed SDK's documented exception
  behavior.
- Never return success-shaped content for a failed operation. Never expose
  stack traces, secrets, internal paths, SQL, or upstream credentials.
- Test the exact channel: `isError`, structured/text content, HTTP status, or
  JSON-RPC error code. A tool error may still be an HTTP 200 response.

## 6. Secure and bound the transport

For network transports, make these decisions explicit:

- Validate both Host and Origin as appropriate, authenticate the caller, and
  authorize every call. The MCP handler is not assumed to provide these checks.
- Bind to loopback by default. Fail closed or require explicit secure
  configuration before accepting a remote bind.
- Enforce request size/depth, rate, concurrency, and execution-time limits.
  Propagate cancellation/abort signals into long-running domain work.
- Redact request bodies, tokens, cookies, client paths, and sensitive results
  from logs. Do not place secrets or personal data in MCP routing headers.
- Keep protocol header and body metadata consistent and test mismatches.
- Treat path normalization and symlink checks as confinement controls, not a
  security sandbox. On hostile mutable filesystems, avoid time-of-check/
  time-of-use gaps by validating at the actual I/O boundary.
- Sanitize results so server filesystem paths and infrastructure identifiers do
  not leak unintentionally.

For stdio, reserve stdout exclusively for protocol frames, send diagnostics to
stderr, create one server/transport for the process lifetime, and shut down
without abandoning active operations.

## 7. Common change playbooks

### Add or change a tool

1. Define the name and schema contract first.
2. Add a typed thin adapter with complete annotations and sanitized errors.
3. Register it in the intended deterministic position.
4. Update discovery metadata and schema assertions.
5. Test success, invalid input, expected domain errors, unexpected-error
   redaction, output validation, and no-side-effect failure paths.
6. Update public client examples and documentation when exposed.

### Add write capability

1. Preserve dry-run as the default when the domain supports it.
2. Require an explicit execute signal for destructive work.
3. Set static annotations for the tool's worst-case valid invocation.
4. Assert authorization, confinement, collision handling, idempotence claims,
   and no-write-on-error behavior before successful writes.

### Change transport or protocol support

1. Define the supported-era and HTTP-method matrix first.
2. Write lifecycle, negotiation, header, authentication, and cancellation tests.
3. Change construction and routing without silently changing tool contracts.
4. Exercise a real SDK client against the handler or built process.

## 8. Test semantics and wire behavior separately

- Unit-test domain operations independently of MCP.
- For semantic tool tests, use the official SDK `Client` against the real MCP
  handler or process and mock only the domain boundary. Let the client perform
  the correct era negotiation.
- Use raw HTTP/JSON-RPC tests for malformed input, required headers, method and
  status behavior, Host/Origin/auth checks, protocol mismatches, and exact wire
  error codes.
- Do not prescribe `initialize` unconditionally: modern and legacy protocols
  have different startup flows.
- Assert deterministic discovery, model-facing descriptions, schema details,
  all safety annotations, `structuredContent`, and `isError`.
- Assert exact domain calls and that invalid input or confinement failure occurs
  before domain invocation.
- Test request limits, cancellation, timeout, error redaction, and shutdown for
  long-running or externally exposed tools.
- Test the built stdio process when stdio is shipped. For HTTP, an in-process
  fetch adapter is acceptable when it exercises the real handler.
- Close clients, handlers, applications, transports, and temporary resources in
  all success and failure paths.

## 9. Verify in risk order

1. Run targeted formatting/linting and type checks for changed files.
2. Run focused schema, tool, server, and security tests.
3. Run the production build.
4. Run whole-project lint and tests when proportionate to the change.
5. Run a live client or built-artifact smoke test for affected transports.
6. Inspect the final diff for dependency, lockfile, schema, registry, docs,
   protocol-version, and deployment-config consistency.

## 10. Avoid these failures

- Do not copy v1 imports, raw-shape compatibility helpers, or 2025 handshakes
  into a v2 greenfield server.
- Do not reuse a stateless HTTP transport across requests or create new
  transports for requests belonging to one sessionful legacy session.
- Do not spawn the CLI or duplicate domain logic inside a tool callback.
- Do not use `any` or double casts to hide SDK incompatibilities.
- Do not assume annotations enforce safety or dry-run defaults make a tool
  read-only.
- Do not assume callback throws become JSON-RPC errors.
- Do not force JSON-only responses when mid-call progress or notifications are
  required.
- Do not rely only on direct callback tests.
- Do not leave protocol identity, supported versions, or remote exposure
  behavior as duplicated unexplained constants.
