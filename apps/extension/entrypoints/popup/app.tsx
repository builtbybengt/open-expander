import { useEffect, useState } from "react"
import { HugeiconsIcon } from "@hugeicons/react"
import { Alert02Icon, ArrowReloadHorizontalIcon, Settings01Icon } from "@hugeicons/core-free-icons"

import { isHostBlocked } from "@workspace/core"
import { Button } from "@workspace/ui/components/button"
import { Kbd } from "@workspace/ui/components/kbd"
import { Logo } from "@workspace/ui/components/logo"
import { Separator } from "@workspace/ui/components/separator"
import { Switch } from "@workspace/ui/components/switch"

import type { CachedData } from "@/lib/messages"
import { EMPTY_DATA, onCacheChange, readCache, sendMessage } from "@/lib/storage"

function useCache() {
  const [data, setData] = useState<CachedData | null>(null)
  useEffect(() => {
    void readCache().then(setData)
    return onCacheChange(setData)
  }, [])
  return data
}

function useActiveHost() {
  const [host, setHost] = useState<string | null>(null)
  useEffect(() => {
    void browser.tabs.query({ active: true, currentWindow: true }).then(([tab]) => {
      try {
        const url = new URL(tab?.url ?? "")
        setHost(url.protocol.startsWith("http") ? url.hostname : null)
      } catch {
        setHost(null)
      }
    })
  }, [])
  return host
}

function formatSyncedAt(timestamp: number | null) {
  if (!timestamp) return "noch nie"
  const minutes = Math.round((Date.now() - timestamp) / 60_000)
  if (minutes < 1) return "gerade eben"
  if (minutes < 60) return `vor ${minutes} Min.`
  return new Date(timestamp).toLocaleString("de-DE", { dateStyle: "short", timeStyle: "short" })
}

const EXPAND_KEY_LABEL = { tab: "Tab", space: "Leertaste", enter: "Enter" } as const

export function App() {
  const data = useCache()
  const host = useActiveHost()
  const [syncing, setSyncing] = useState(false)

  useEffect(() => {
    // Opening the popup is a good moment to refresh.
    void sendMessage({ type: "sync" }).catch(() => undefined)
  }, [])

  const sync = async () => {
    setSyncing(true)
    try {
      await sendMessage({ type: "sync" })
    } finally {
      setSyncing(false)
    }
  }

  const open = (path: string) => {
    void sendMessage({ type: "openDashboard", path })
    window.close()
  }

  if (!data) return <div className="flex h-40 items-center justify-center text-sm text-muted-foreground">Lädt…</div>
  const { signedIn, account, settings, templates } = data ?? EMPTY_DATA
  const blocked = host ? isHostBlocked(host, settings.blocklist) : false

  return (
    <div className="flex flex-col">
      <header className="flex items-center justify-between px-4 py-3">
        <Logo className="text-sm" />
        {signedIn && (
          <Button variant="ghost" size="icon-sm" aria-label="Einstellungen" onClick={() => open("/dashboard/settings")}>
            <HugeiconsIcon icon={Settings01Icon} />
          </Button>
        )}
      </header>
      <Separator />

      {!signedIn ? (
        <div className="flex flex-col gap-3 p-4">
          <p className="text-sm text-muted-foreground">
            Melde dich in der Open-Expander-Web-App an. Die Extension übernimmt die Anmeldung automatisch.
          </p>
          <Button onClick={() => open("/sign-in?redirect_url=/dashboard")}>Anmelden</Button>
          <Button variant="outline" onClick={() => void sync()} disabled={syncing}>
            Ich bin angemeldet – erneut prüfen
          </Button>
        </div>
      ) : (
        <div className="flex flex-col gap-4 p-4">
          <div className="flex flex-col gap-0.5">
            <span className="truncate text-sm font-medium">{account?.name || account?.email}</span>
            {account?.name && <span className="truncate text-xs text-muted-foreground">{account.email}</span>}
          </div>

          <div className="flex items-center justify-between gap-2 rounded-md border border-border px-3 py-2">
            <div className="flex flex-col">
              <span className="text-sm">{templates.length} Textbausteine</span>
              <span className="text-xs text-muted-foreground">Synchronisiert {formatSyncedAt(data.syncedAt)}</span>
            </div>
            <Button variant="ghost" size="icon-sm" aria-label="Jetzt synchronisieren" onClick={() => void sync()} disabled={syncing}>
              <HugeiconsIcon icon={ArrowReloadHorizontalIcon} className={syncing ? "animate-spin" : undefined} />
            </Button>
          </div>

          {data.error && (
            <p className="flex items-start gap-2 text-xs text-destructive">
              <HugeiconsIcon icon={Alert02Icon} className="mt-0.5 size-3.5 shrink-0" />
              {data.error}
            </p>
          )}

          {host && (
            <label className="flex items-center justify-between gap-3">
              <span className="flex min-w-0 flex-col">
                <span className="text-sm">Auf dieser Seite aktiv</span>
                <span className="truncate text-xs text-muted-foreground">{host}</span>
              </span>
              <Switch
                checked={!blocked}
                onCheckedChange={(active) => void sendMessage({ type: "toggleSite", host, blocked: !active })}
              />
            </label>
          )}

          <div className="flex flex-col gap-1.5 text-xs text-muted-foreground">
            <span className="flex items-center gap-1.5">
              Kürzel tippen + <Kbd>{EXPAND_KEY_LABEL[settings.expandKey]}</Kbd>
            </span>
            <span className="flex items-center gap-1.5">
              Suchen mit <Kbd>Strg</Kbd>+<Kbd>Leertaste</Kbd>
            </span>
          </div>

          <Button onClick={() => open("/dashboard")}>Textbausteine verwalten</Button>
        </div>
      )}
    </div>
  )
}
