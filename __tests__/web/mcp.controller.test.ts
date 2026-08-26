import { request as httpRequest, type OutgoingHttpHeaders, type Server } from 'node:http'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { WebPathResolver } from '../../src/web/providers/path-resolver.js'
import { getWebMcpToolRegistrations } from '../../src/web/servers/mcp-tools/index.js'

import {
  closeWebMcpTestApp,
  createWebMcpTestApp,
  EXPECTED_MCP_TOOL_NAMES,
  listMcpTools,
  MCP_PROTOCOL_VERSION,
  postRawMcp,
  type WebMcpTestApp,
} from './mcp-test-helpers.js'

const MODERN_META = {
  'io.modelcontextprotocol/clientCapabilities': {},
  'io.modelcontextprotocol/clientInfo': { name: 'raw-vitest', version: '1.0.0' },
  'io.modelcontextprotocol/protocolVersion': MCP_PROTOCOL_VERSION,
}

describe('web MCP controller', () => {
  let testApp: WebMcpTestApp | undefined

  beforeEach(async () => {
    testApp = await createWebMcpTestApp()
  })

  afterEach(async () => {
    await closeWebMcpTestApp(testApp)
    testApp = undefined
  })

  it('discovers the modern endpoint with a pinned v2 client', () => {
    expect(requireTestApp().client.getDiscoverResult()).toBeDefined()
  })

  it('lists exactly the expected MCP tools', async () => {
    const { tools } = await listMcpTools(requireTestApp())

    expect(tools.map(tool => tool.name)).toEqual([...EXPECTED_MCP_TOOL_NAMES])
  })

  it('composes exactly the expected tool registrations', () => {
    const currentTestApp = requireTestApp()
    const tools = getWebMcpToolRegistrations({
      pathResolver: currentTestApp.app.get(WebPathResolver),
    })

    expect(tools.map(tool => tool.name)).toEqual([...EXPECTED_MCP_TOOL_NAMES])
  })

  it('rejects a 2025 initialization request without activating a fallback', async () => {
    const response = await postRawMcp(requireTestApp().baseUrl, {
      id: 1,
      jsonrpc: '2.0',
      method: 'initialize',
      params: {
        capabilities: {},
        clientInfo: { name: 'legacy-vitest', version: '1.0.0' },
        protocolVersion: '2025-11-25',
      },
    })

    expect(response.status).toBe(400)
    expect(response.text).toContain(MCP_PROTOCOL_VERSION)
    expect(response.headers.get('mcp-session-id')).toBeNull()
  })

  it('rejects protocol header and body metadata mismatches', async () => {
    const response = await postRawMcp(
      requireTestApp().baseUrl,
      modernListRequest(2),
      modernHeaders('tools/list', { 'MCP-Protocol-Version': '2025-11-25' }),
    )

    expect(response.status).toBe(400)
    expect(response.text).toContain('mismatch')
  })

  it('rejects malformed modern requests', async () => {
    const response = await postRawMcp(
      requireTestApp().baseUrl,
      { method: 'tools/list', params: { _meta: MODERN_META } },
      modernHeaders('tools/list'),
    )

    expect(response.status).toBe(400)
  })

  it.each([
    ['non-loopback Host', 'example.com', undefined],
    ['malformed Host', '[invalid', undefined],
    ['non-loopback Origin', '127.0.0.1', 'https://example.com'],
    ['malformed Origin', '127.0.0.1', 'not a url'],
  ] as const)('rejects %s', async (_label, host, origin) => {
    expect(await postWithNodeHeaders(requireTestApp().baseUrl, host, origin)).toBe(403)
  })

  it('rejects a missing Host header', async () => {
    expect(await postWithNodeHeaders(requireTestApp().baseUrl, false)).toBe(400)
  })

  it('allows non-browser clients to omit Origin', async () => {
    const response = await postRawMcp(
      requireTestApp().baseUrl,
      modernListRequest(3),
      modernHeaders('tools/list'),
    )

    expect(response.status).toBe(200)
  })

  it.each(['GET', 'DELETE'] as const)('returns 405 for %s', async (method) => {
    const response = await fetch(`${requireTestApp().baseUrl}/mcp`, { method })

    expect(response.status).toBe(405)
    expect(response.headers.get('allow')).toBe('POST')
  })

  it('keeps repeated modern requests stateless', async () => {
    const first = await postRawMcp(
      requireTestApp().baseUrl,
      modernListRequest(4),
      modernHeaders('tools/list'),
    )
    const second = await postRawMcp(
      requireTestApp().baseUrl,
      modernListRequest(5),
      modernHeaders('tools/list'),
    )

    expect([first.status, second.status]).toEqual([200, 200])
    expect(first.headers.get('mcp-session-id')).toBeNull()
    expect(second.headers.get('mcp-session-id')).toBeNull()
  })

  it('leaves no open client, socket, server, or Nest handle after teardown', async () => {
    const disposableApp = await createWebMcpTestApp()
    const { app, baseUrl } = disposableApp

    await closeWebMcpTestApp(disposableApp)

    const { tools } = await listMcpTools(disposableApp)

    expect((app.getHttpServer() as Server).listening).toBe(false)
    expect(tools).toEqual([])
    await expect(fetch(`${baseUrl}/mcp`, { method: 'POST' })).rejects.toThrow()
  })

  function requireTestApp(): WebMcpTestApp {
    if (testApp === undefined) {
      throw new Error('Expected test app to be initialized')
    }

    return testApp
  }
})

function modernHeaders(method: string, extra: Record<string, string> = {}): Record<string, string> {
  return {
    'MCP-Protocol-Version': MCP_PROTOCOL_VERSION,
    'Mcp-Method': method,
    ...extra,
  }
}

function modernListRequest(id: number): object {
  return { id, jsonrpc: '2.0', method: 'tools/list', params: { _meta: MODERN_META } }
}

async function postWithNodeHeaders(
  baseUrl: string,
  host: string | false,
  origin?: string,
): Promise<number> {
  const headers: OutgoingHttpHeaders = {
    'Accept': 'application/json, text/event-stream',
    'Content-Type': 'application/json',
    'MCP-Protocol-Version': MCP_PROTOCOL_VERSION,
    'Mcp-Method': 'tools/list',
  }
  if (host !== false) {
    headers.Host = host
  }
  if (origin !== undefined) {
    headers.Origin = origin
  }

  return new Promise((resolve, reject) => {
    const request = httpRequest(new URL('/mcp', baseUrl), {
      headers,
      method: 'POST',
      setHost: host !== false,
    }, (response) => {
      response.resume()
      response.once('end', () => {
        resolve(response.statusCode ?? 0)
      })
    })
    request.once('error', reject)
    request.end(JSON.stringify(modernListRequest(20)))
  })
}
