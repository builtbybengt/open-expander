"use client"

import { useEffect } from "react"

import { useConvexAuth, useMutation } from "convex/react"

import { api } from "@workspace/backend/convex/_generated/api"

/** Create/refresh the Convex user row once the Clerk session is ready. */
export function UserSync() {
  const { isAuthenticated } = useConvexAuth()
  const store = useMutation(api.users.store)

  useEffect(() => {
    if (isAuthenticated) void store()
  }, [isAuthenticated, store])

  return null
}
