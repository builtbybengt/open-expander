export const CLERK_PUBLISHABLE_KEY = import.meta.env.WXT_PUBLIC_CLERK_PUBLISHABLE_KEY as string
export const CONVEX_URL = import.meta.env.WXT_PUBLIC_CONVEX_URL as string
export const WEB_APP_URL = (import.meta.env.WXT_PUBLIC_WEB_APP_URL as string | undefined) ?? "http://localhost:3000"
