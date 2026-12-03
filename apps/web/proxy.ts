import { clerkMiddleware, createRouteMatcher } from "@clerk/nextjs/server"
import {
  NextResponse,
  type NextFetchEvent,
  type NextRequest,
} from "next/server"

const isProtected = createRouteMatcher(["/dashboard(.*)"])

const clerk = clerkMiddleware(async (auth, req) => {
  if (isProtected(req)) await auth.protect()
})

// The MCP endpoint authenticates with its own API keys; Clerk would try to read `oe_…` as a session JWT
// and, on a development instance, redirect GET requests to its handshake.
export default function proxy(req: NextRequest, event: NextFetchEvent) {
  if (req.nextUrl.pathname.startsWith("/api/mcp")) return NextResponse.next()
  return clerk(req, event)
}

export const config = {
  matcher: [
    "/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    "/(api|trpc)(.*)",
  ],
}
