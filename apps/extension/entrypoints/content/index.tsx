import { createRoot, type Root } from "react-dom/client"

import { deepActiveElement, getEditable } from "@/lib/editable"
import type { ContentMessage } from "@/lib/messages"

import css from "./style.css?inline"
import { App } from "./app"
import { initController, insertById, onOverlayOpen, openSearch } from "./controller"

/**
 * Tailwind v4 registers its internal variables with `@property`, which is
 * ignored inside a shadow root. Hoist those rules into the page once.
 */
function hoistPropertyRules(styles: string) {
  const rules = styles.match(/@property\s+--tw-[\w-]+\s*\{[^}]*\}/g)
  if (!rules?.length || document.getElementById("open-expander-properties")) return
  const style = document.createElement("style")
  style.id = "open-expander-properties"
  style.textContent = rules.join("\n")
  document.head.append(style)
}

const HOST_STYLES: Record<string, string> = {
  position: "fixed",
  inset: "0",
  width: "100vw",
  height: "100vh",
  "max-width": "none",
  "max-height": "none",
  margin: "0",
  padding: "0",
  border: "0",
  background: "transparent",
  overflow: "visible",
  "z-index": "2147483647",
  "pointer-events": "none",
  display: "block",
}

/**
 * Keep the overlay above everything on the page. Sites like Gmail stack
 * their own UI with high z-indexes and modal dialogs, so we put the host
 * into the browser's top layer (Popover API). Showing it again moves it
 * to the top of that layer, above dialogs the page opened in the meantime.
 */
function makeTopmost(host: HTMLElement) {
  for (const [name, value] of Object.entries(HOST_STYLES)) host.style.setProperty(name, value, "important")
  if (typeof host.showPopover !== "function") return () => undefined
  host.setAttribute("popover", "manual")
  const raise = () => {
    try {
      if (host.matches(":popover-open")) host.hidePopover()
      host.showPopover()
    } catch {
      // Not connected yet or popover unsupported: the z-index still applies.
    }
  }
  raise()
  return raise
}

export default defineContentScript({
  matches: ["<all_urls>"],
  allFrames: true,
  runAt: "document_idle",
  cssInjectionMode: "manual",

  async main(ctx) {
    let mounted: Promise<void> | null = null

    const mount = () =>
      (mounted ??= (async () => {
        hoistPropertyRules(css)
        let uiHost: HTMLElement | null = null
        const ui = await createShadowRootUi<Root>(ctx, {
          name: "open-expander-ui",
          // We position the host ourselves (top layer), see makeTopmost.
          position: "inline",
          anchor: "html",
          css,
          isolateEvents: ["keydown", "keyup", "keypress", "input", "focusin", "focusout"],
          onMount(container, _shadow, host) {
            uiHost = host
            const raise = makeTopmost(host)
            onOverlayOpen(raise)
            const root = createRoot(container)
            root.render(<App />)
            return root
          },
          onRemove(root) {
            root?.unmount()
          },
        })
        ui.mount()
        await initController(uiHost!)
      })())

    if (window.top === window) {
      void mount()
    } else {
      // Pages like Search Console embed many hidden iframes. Only add our UI to a
      // frame once the user actually works in a text field there.
      const onFocus = (event: FocusEvent) => {
        if (!getEditable(event.composedPath()[0] as Element)) return
        document.removeEventListener("focusin", onFocus, true)
        void mount()
      }
      document.addEventListener("focusin", onFocus, true)
      if (getEditable(deepActiveElement())) void mount()
    }

    browser.runtime.onMessage.addListener((message: ContentMessage) => {
      // Only the frame that has focus reacts (the background targets the frame id).
      if (message.type !== "openSearch" && message.type !== "insertTemplate") return
      void mount().then(() => {
        if (message.type === "openSearch") openSearch()
        else insertById(message.templateId)
      })
    })
  },
})
