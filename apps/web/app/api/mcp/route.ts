import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js"

import { createMcpServer } from "@/lib/mcp-server"

/**
 * Remote MCP endpoint (Streamable HTTP, stateless).
 * Authenticate with a personal API key from Settings (see readApiKey).
 */

export const dynamic = "force-dynamic"

function unauthorized(message: string) {
  return Response.json(
    { jsonrpc: "2.0", error: { code: -32001, message }, id: null },
    {
      status: 401,
      headers: { "WWW-Authenticate": 'Bearer realm="open-expander"' },
    }
  )
}

/**
 * Accepts the key as `Authorization: Bearer oe_…`, a bare `Authorization: oe_…`, `X-API-Key: oe_…`,
 * or `?key=oe_…`. Some MCP clients (e.g. Claude connectors) reserve the Authorization header for OAuth,
 * so the other forms are fallbacks.
 */
function readApiKey(request: Request): string | undefined {
  const authorization = request.headers.get("authorization")?.trim() ?? ""
  const fromAuthorization = authorization.match(
    /^(?:Bearer\s+)?(oe_\S+)$/i
  )?.[1]
  const fromHeader = request.headers.get("x-api-key")?.trim()
  const fromQuery = new URL(request.url).searchParams.get("key")?.trim()
  return fromAuthorization || fromHeader || fromQuery || undefined
}

async function handle(request: Request) {
  const apiKey = readApiKey(request)
  if (!apiKey) {
    // Header names only, never values: helps debug clients that drop custom headers.
    console.warn("[mcp] no API key", {
      headers: [...request.headers.keys()].join(","),
    })
    return unauthorized(
      "Missing API key. Create one under Settings → API keys and send it as `Authorization: Bearer oe_…`, `X-API-Key: oe_…` or `?key=oe_…`."
    )
  }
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
