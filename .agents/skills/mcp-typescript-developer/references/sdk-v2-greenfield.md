# SDK v2 greenfield TypeScript MCP servers

Read this reference when creating a new TypeScript MCP server or working in a
project that already uses the split v2 packages. Re-check the installed package
types and official documentation because the stable line continues to evolve.

## Runtime and dependencies

The current v2 baseline implements protocol `2026-07-28`, requires Node.js 20
or newer, and is ESM-first while also shipping CommonJS builds.

| Need | Package |
| --- | --- |
| Server, `McpServer`, HTTP handler, server types | `@modelcontextprotocol/server` |
| Node HTTP/Web Standard bridge | `@modelcontextprotocol/node` |
| Express, Fastify, or Hono integration | Matching `@modelcontextprotocol/*` adapter plus its framework peer |
| Client used by tests or local tools | `@modelcontextprotocol/client` |
| Public raw protocol Zod schema constants only | `@modelcontextprotocol/core` |
| Tool schemas | Zod v4, or another supported Standard Schema implementation |

Do not import `@modelcontextprotocol/core-internal`; it is private and not a
public dependency. Declare packages in each workspace member that imports them.
Put shipped runtime imports in `dependencies` and test-only client imports in
`devDependencies`.

Declare a compatible Node `engines` range. With TypeScript versions that no
longer include `@types/*` automatically, add Node to `compilerOptions.types`
when the SDK's declarations require it.

Authoritative starting points:

- [v2 server package](https://github.com/modelcontextprotocol/typescript-sdk/blob/main/packages/server/README.md)
- [v1 to v2 migration guide](https://github.com/modelcontextprotocol/typescript-sdk/blob/main/docs/migration/upgrade-to-v2.md)
- [2026-07-28 protocol specification](https://modelcontextprotocol.io/specification/2026-07-28)

## Register schema-first tools

Prefer a complete Standard Schema object such as `z.object(...)`; v2 raw Zod
shapes are deprecated compatibility overloads. The schema drives discovery,
validation, and callback inference.

```ts
import { McpServer } from '@modelcontextprotocol/server'
import * as z from 'zod/v4'

const server = new McpServer({ name: 'catalog', version: '1.0.0' })

server.registerTool(
  'catalog-price',
  {
    title: 'Catalog price',
    description: 'Return the current price of one catalog item.',
    inputSchema: z.object({
      itemId: z.string().min(1).max(100).describe('Stable catalog item ID.'),
    }),
    outputSchema: z.object({
      itemId: z.string(),
      priceCents: z.number().int().nonnegative(),
    }),
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
  },
  async ({ itemId }) => {
    const output = { itemId, priceCents: 1250 }
    return {
      content: [{ type: 'text', text: `$${(output.priceCents / 100).toFixed(2)}` }],
      structuredContent: output,
    }
  },
)
```

When a tool has no arguments, omit `inputSchema`. Its single callback parameter
is then the request context, not an empty arguments object. Define a schema if
that distinction would be ambiguous in a shared helper.

Output schemas require matching `structuredContent` on successful results; the
SDK validates it. Keep the text block useful but concise. Avoid transforms that
validate into a different value unless the returned raw structured value still
matches the advertised JSON representation.

Tool annotations are static hints. Set them from the most consequential valid
invocation and enforce authorization separately.

## Serve modern HTTP through the handler factory

Prefer `createMcpHandler(factory)`. It creates a fresh server instance per
request and provides a Web Standard `fetch` handler. Keep shared pools and
services outside the factory and pass narrow request-scoped dependencies into
composition.

```ts
import { createMcpHandler, McpServer } from '@modelcontextprotocol/server'

function buildServer(): McpServer {
  const server = new McpServer({ name: 'catalog', version: '1.0.0' })
  // Register tools from the deterministic registry.
  return server
}

export const mcpHandler = createMcpHandler(buildServer)
```

Use `toNodeHandler` from `@modelcontextprotocol/node` or the relevant framework
adapter when the host does not consume Web Standard `Request`/`Response`.
Middleware must validate Host, Origin, credentials, and authorization before
calling the MCP handler; the handler does not provide those controls.

Modern `2026-07-28` Streamable HTTP is POST-only, does not use the legacy
initialization handshake or protocol sessions, and carries routing/version
metadata on each request. Let the SDK encode it. If raw HTTP middleware or tests
touch the envelope, verify required protocol version, method/name headers, body
metadata, and header/body agreement against the current specification.

`responseMode: 'json'` disables streaming and drops mid-call notifications.
Choose it only when that tradeoff is acceptable. Call `handler.close()` during
shutdown; it aborts in-flight exchanges and prevents future handling.

See the official [HTTP serving guide](https://github.com/modelcontextprotocol/typescript-sdk/blob/main/docs/serving/http.md)
and [Streamable HTTP specification](https://modelcontextprotocol.io/specification/2026-07-28/basic/transports/streamable-http).

## Test with the official client

Drive the real handler in process so the client performs version negotiation
and validates the semantic contract:

```ts
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client'

const transport = new StreamableHTTPClientTransport(new URL('http://test.local/mcp'), {
  fetch: (url, init) => mcpHandler.fetch(new Request(url, init)),
})
const client = new Client({ name: 'mcp-test', version: '1.0.0' })

await client.connect(transport)
try {
  const listed = await client.listTools()
  const result = await client.callTool({ name: 'catalog-price', arguments: { itemId: 'A1' } })
  // Assert discovery, structuredContent, text fallback, and isError semantics.
} finally {
  await client.close()
  await mcpHandler.close()
}
```

Use raw HTTP tests in addition for malformed headers, status codes, security
middleware, and exact protocol errors. `InMemoryTransport` exercises 2025-era
instances, so do not use it as proof of modern HTTP behavior. Spawn the built
process for stdio coverage.

See the official [testing examples](https://github.com/modelcontextprotocol/typescript-sdk/blob/main/examples/guides/testing.examples.ts).
