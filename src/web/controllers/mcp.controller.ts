import { localhostHostValidation, localhostOriginValidation } from '@modelcontextprotocol/node'
import { Controller, Delete, Get, Inject, Post, Req, Res } from '@nestjs/common'
import type { ServerResponse } from 'node:http'

import { type HttpRequestWithBody, WebMcpServerFactory } from '../servers/mcp-server.js'

const validateLocalHost = localhostHostValidation()
const validateLocalOrigin = localhostOriginValidation()

@Controller('mcp')
export class McpController {
  public constructor(@Inject(WebMcpServerFactory) private readonly mcpServerFactory: WebMcpServerFactory) {}

  @Post()
  public async post(@Req() request: HttpRequestWithBody, @Res() response: ServerResponse): Promise<void> {
    if (!validateLocalHost(request, response) || !validateLocalOrigin(request, response)) {
      return
    }

    await this.mcpServerFactory.handleHttpRequest(request, response)
  }

  @Get()
  public get(@Res() response: ServerResponse): void {
    respondMethodNotAllowed(response)
  }

  @Delete()
  public delete(@Res() response: ServerResponse): void {
    respondMethodNotAllowed(response)
  }
}

function respondMethodNotAllowed(response: ServerResponse): void {
  response.statusCode = 405
  response.setHeader('Allow', 'POST')
  response.end()
}
