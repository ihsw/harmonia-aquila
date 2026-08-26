import type {
  McpServer,
  StandardSchemaWithJSON,
  ToolAnnotations,
  ToolCallback,
} from '@modelcontextprotocol/server'

import type { WebPathResolver } from '../../providers/path-resolver.js'

export interface WebMcpToolContext {
  pathResolver: WebPathResolver
}

interface WebMcpToolOptions<InputSchema extends StandardSchemaWithJSON> {
  _meta?: Record<string, unknown>
  annotations?: ToolAnnotations
  description?: string
  inputSchema: InputSchema
  title?: string
}

interface WebMcpToolDefinition<InputSchema extends StandardSchemaWithJSON> {
  handler: ToolCallback<InputSchema>
  name: string
  options: WebMcpToolOptions<InputSchema>
}

export interface WebMcpToolRegistration {
  name: string
  register: (server: McpServer) => void
}

export function defineWebMcpTool<InputSchema extends StandardSchemaWithJSON>(
  tool: WebMcpToolDefinition<InputSchema>,
): WebMcpToolRegistration {
  return {
    name: tool.name,
    register: (server) => {
      server.registerTool(tool.name, tool.options, tool.handler)
    },
  }
}
