// eslint-disable-next-line import/no-extraneous-dependencies -- the official MCP client is intentionally test-only
import {
  type CallToolResult,
  Client,
  type ListToolsResult,
  StreamableHTTPClientTransport,
} from '@modelcontextprotocol/client'
import type { INestApplication } from '@nestjs/common'
import { realpath } from 'node:fs/promises'
import type { Server } from 'node:http'

import { createWebApp } from '../../src/web/main.js'
import {
  MANAGE_ALBUMS_LIST_TOOL_NAME,
  MANAGE_ALBUMS_ORGANIZE_FILES_TOOL_NAME,
  MANAGE_ALBUMS_SUMMARIZE_SOURCE_DIR_TOOL_NAME,
  MANAGE_ALBUMS_VALIDATE_TOOL_NAME,
} from '../../src/web/schemas/mcp/manage-albums.js'
import {
  MANAGE_AUDIOBOOKS_CONVERT_FILE_TOOL_NAME,
  MANAGE_AUDIOBOOKS_COPY_AND_RENAME_TOOL_NAME,
  MANAGE_AUDIOBOOKS_CRAWL_TOOL_NAME,
  MANAGE_AUDIOBOOKS_MERGE_TOOL_NAME,
  MANAGE_AUDIOBOOKS_SET_METADATA_TOOL_NAME,
  MANAGE_AUDIOBOOKS_VALIDATE_TOOL_NAME,
} from '../../src/web/schemas/mcp/manage-audiobooks.js'
import { createTempDir, removeTempDir } from '../test-helpers.js'

export const MCP_PROTOCOL_VERSION = '2026-07-28'

export const EXPECTED_MCP_TOOL_NAMES = [
  MANAGE_ALBUMS_LIST_TOOL_NAME,
  MANAGE_ALBUMS_SUMMARIZE_SOURCE_DIR_TOOL_NAME,
  MANAGE_ALBUMS_VALIDATE_TOOL_NAME,
  MANAGE_ALBUMS_ORGANIZE_FILES_TOOL_NAME,
  MANAGE_AUDIOBOOKS_VALIDATE_TOOL_NAME,
  MANAGE_AUDIOBOOKS_CRAWL_TOOL_NAME,
  MANAGE_AUDIOBOOKS_COPY_AND_RENAME_TOOL_NAME,
  MANAGE_AUDIOBOOKS_CONVERT_FILE_TOOL_NAME,
  MANAGE_AUDIOBOOKS_MERGE_TOOL_NAME,
  MANAGE_AUDIOBOOKS_SET_METADATA_TOOL_NAME,
] as const

export interface RawMcpResponse {
  body: unknown
  headers: Headers
  status: number
  text: string
}

export interface WebMcpTestApp {
  app: INestApplication
  baseUrl: string
  client: Client
  destDir: string
  sourceDir: string
}

export async function createWebMcpTestApp(): Promise<WebMcpTestApp> {
  const destDir = await realpath(await createTempDir('web-mcp-dest-'))
  const sourceDir = await realpath(await createTempDir('web-mcp-source-'))
  const app = await createWebApp({ destDir, sourceDir })
  await app.listen(0, '127.0.0.1')
  const baseUrl = getBaseUrl(app.getHttpServer() as Server)
  const client = new Client(
    { name: 'harmonia-aquila-vitest', version: '1.0.0' },
    { versionNegotiation: { mode: { pin: MCP_PROTOCOL_VERSION } } },
  )
  const transport = new StreamableHTTPClientTransport(new URL(`${baseUrl}/mcp`))

  try {
    await client.connect(transport)
  }
  catch (error) {
    await app.close()
    await removeTempDir(destDir)
    await removeTempDir(sourceDir)
    throw error
  }

  return { app, baseUrl, client, destDir, sourceDir }
}

export async function closeWebMcpTestApp(testApp: WebMcpTestApp | undefined): Promise<void> {
  if (testApp === undefined) {
    return
  }

  try {
    await testApp.client.close()
  }
  finally {
    await testApp.app.close()
    await removeTempDir(testApp.destDir)
    await removeTempDir(testApp.sourceDir)
  }
}

export async function callMcpTool(
  testApp: WebMcpTestApp,
  name: string,
  toolArguments: Record<string, unknown>,
): Promise<CallToolResult> {
  return testApp.client.callTool({ arguments: toolArguments, name })
}

export async function listMcpTools(testApp: WebMcpTestApp): Promise<ListToolsResult> {
  return testApp.client.listTools()
}

export async function postRawMcp(
  baseUrl: string,
  body: unknown,
  headers: Record<string, string> = {},
): Promise<RawMcpResponse> {
  const response = await fetch(`${baseUrl}/mcp`, {
    body: JSON.stringify(body),
    headers: {
      'Accept': 'application/json, text/event-stream',
      'Content-Type': 'application/json',
      ...headers,
    },
    method: 'POST',
  })
  const text = await response.text()

  return {
    body: parseResponseBody(text),
    headers: response.headers,
    status: response.status,
    text,
  }
}

export function getToolText(response: CallToolResult): string {
  const textContent = response.content.find(content => content.type === 'text')

  if (textContent?.type !== 'text') {
    throw new Error('Expected MCP tool response text content')
  }

  return textContent.text
}

function getBaseUrl(server: Server): string {
  const address = server.address()

  if (address === null || typeof address === 'string') {
    throw new Error('Expected server to listen on a TCP address')
  }

  return `http://127.0.0.1:${address.port.toString()}`
}

function parseResponseBody(text: string): unknown {
  try {
    return JSON.parse(text) as unknown
  }
  catch {
    return text
  }
}
