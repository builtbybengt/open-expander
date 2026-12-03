import tailwindcss from "@tailwindcss/vite"
import { loadEnv } from "vite"
import { defineConfig } from "wxt"

// Read env per mode, so `wxt build` picks up .env.production(.local), not just .env.
const env = (mode: string) => ({
  ...loadEnv(mode, process.cwd(), "WXT_"),
  ...process.env,
})

// See https://wxt.dev/api/config.html
export default defineConfig({
  modules: ["@wxt-dev/module-react", "@wxt-dev/auto-icons"],
  autoIcons: {
    baseIconPath: "assets/icon.png",
    developmentIndicator: false,
  },
  // Next.js (apps/web) owns port 3000; WXT would otherwise also grab it on IPv6.
  dev: {
    server: { port: 3100 },
  },
  vite: () => ({
    plugins: [tailwindcss()],
  }),
  manifest: ({ browser, mode }) => {
    const { WXT_PUBLIC_WEB_APP_URL, WXT_EXTENSION_KEY } = env(mode)
    const syncHost = WXT_PUBLIC_WEB_APP_URL ?? "http://localhost:3000"
    return {
      name: "Open Expander",
      description:
        "Textbausteine mit Variablen, Formularen und Team-Sharing – in jedem Textfeld.",
      // A fixed key keeps the extension ID stable, which Clerk needs (allowed origins).
      ...(WXT_EXTENSION_KEY && browser !== "firefox" && browser !== "safari"
        ? { key: WXT_EXTENSION_KEY }
        : {}),
      permissions: [
        "storage",
        "contextMenus",
        "scripting",
        "tabs",
        "alarms",
        "cookies",
      ],
      host_permissions: ["<all_urls>"],
      action: { default_title: "Open Expander" },
      ...(browser === "firefox"
        ? {
            browser_specific_settings: {
              gecko: {
                id: "open-expander@example.com",
                strict_min_version: "128.0",
              },
            },
          }
        : {}),
      // Clerk syncs the session from the web app.
      externally_connectable:
        browser === "firefox" || browser === "safari"
          ? undefined
          : { matches: [`${syncHost}/*`] },
    }
  },
})
