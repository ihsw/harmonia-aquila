import { type NodeMcpRequestHandler, toNodeHandler } from '@modelcontextprotocol/node'
import { createMcpHandler, type McpHttpHandler, McpServer } from '@modelcontextprotocol/server'
import { Inject, Injectable, type OnModuleDestroy } from '@nestjs/common'
import type { IncomingMessage, ServerResponse } from 'node:http'

import { WebPathResolver } from '../providers/path-resolver.js'

import { getWebMcpToolRegistrations } from './mcp-tools/index.js'

export type HttpRequestWithBody = IncomingMessage & {
  body?: unknown
  method: string
  url: string
}

@Injectable()
export class WebMcpServerFactory implements OnModuleDestroy {
  private readonly handler: McpHttpHandler
  private readonly nodeHandler: NodeMcpRequestHandler

  public constructor(@Inject(WebPathResolver) private readonly pathResolver: WebPathResolver) {
    this.handler = createMcpHandler(() => this.createServer(), {
      legacy: 'reject',
      responseMode: 'auto',
    })
    this.nodeHandler = toNodeHandler(this.handler)
  }

  public async handleHttpRequest(request: HttpRequestWithBody, response: ServerResponse): Promise<void> {
    await this.nodeHandler(request, response, request.body)
  }

  public async onModuleDestroy(): Promise<void> {
    await this.handler.close()
  }

  private createServer(): McpServer {
    const server = new McpServer({
      name: 'harmonia-aquila-web',
      version: '1.0.0',
    })
    const context = { pathResolver: this.pathResolver }

    for (const tool of getWebMcpToolRegistrations(context)) {
      tool.register(server)
    }

    return server
  }
}
