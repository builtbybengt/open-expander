import { useEffect, useState, useSyncExternalStore } from "react"

import { cn } from "@workspace/ui/lib/utils"

import { Bubble } from "./bubble"
import { getState, isBlocked, subscribe } from "./controller"
import { FormDialog } from "./form-dialog"
import { GmailSidebar } from "./gmail-sidebar"
import { SearchDialog } from "./search-dialog"
import { Toasts } from "./toasts"

function useOverlay() {
  return useSyncExternalStore(subscribe, getState, getState)
}

function useDarkMode() {
  const query = "(prefers-color-scheme: dark)"
  const [dark, setDark] = useState(() => window.matchMedia(query).matches)
  useEffect(() => {
    const media = window.matchMedia(query)
    const listener = (event: MediaQueryListEvent) => setDark(event.matches)
    media.addEventListener("change", listener)
    return () => media.removeEventListener("change", listener)
  }, [])
  return dark
}

export function App() {
  // Menus (e.g. selects) portal in here so they inherit the overlay fonts and theme.
  const [portal, setPortal] = useState<HTMLDivElement | null>(null)
  const state = useOverlay()
  const dark = useDarkMode()
  const blocked = isBlocked()
  const { settings } = state.data
  const showSidebar =
    !blocked && settings.gmailSidebarEnabled && location.hostname === "mail.google.com" && window.top === window

  return (
    <div className={cn("oe-root", dark && "dark")}>
      {!blocked && settings.bubbleEnabled && state.focused && !state.search && !state.form && (
        <Bubble target={state.focused} />
      )}
      {showSidebar && <GmailSidebar open={state.sidebarOpen} templates={state.data.templates} />}
      {state.search && <SearchDialog templates={state.data.templates} />}
      {state.form && portal && <FormDialog request={state.form} portalContainer={portal} />}
      <Toasts toasts={state.toasts} />
      <div ref={setPortal} className="pointer-events-auto" />
    </div>
  )
}
