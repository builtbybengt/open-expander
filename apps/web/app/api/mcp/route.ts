import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js"

import { createMcpServer } from "@/lib/mcp-server"

/**
 * Remote MCP endpoint (Streamable HTTP, stateless).
 * Authenticate with a personal API key from Settings:
 *   Authorization: Bearer oe_…
 */

export const dynamic = "force-dynamic"

function unauthorized(message: string) {
  return Response.json(
    { jsonrpc: "2.0", error: { code: -32001, message }, id: null },
    { status: 401, headers: { "WWW-Authenticate": 'Bearer realm="open-expander"' } }
  )
}

async function handle(request: Request) {
  const header = request.headers.get("authorization") ?? ""
  const apiKey = header.match(/^Bearer\s+(\S+)$/i)?.[1]
  if (!apiKey) return unauthorized("Missing API key. Create one under Settings → API keys and send it as a Bearer token.")
  if (!apiKey.startsWith("oe_")) return unauthorized("Invalid API key")

  const server = createMcpServer(apiKey)
  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  })
  // Stateless: a fresh server per request, no session state to clean up.
  await server.connect(transport)
  return await transport.handleRequest(request)
}

export { handle as GET, handle as POST, handle as DELETE }
