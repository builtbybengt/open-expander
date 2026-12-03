"use client"

import { useState } from "react"

import { useAction, useMutation, useQuery } from "convex/react"
import { toast } from "sonner"

import { errorMessage, formatRelative } from "@/lib/format"
import { CheckmarkCircle02Icon, Copy01Icon, Delete02Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { api } from "@workspace/backend/convex/_generated/api"
import type { Id } from "@workspace/backend/convex/_generated/dataModel"
import { Button } from "@workspace/ui/components/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@workspace/ui/components/card"
import { Input } from "@workspace/ui/components/input"

function useCopy() {
  const [copied, setCopied] = useState<string | null>(null)
  const copy = async (id: string, text: string) => {
    await navigator.clipboard.writeText(text)
    setCopied(id)
    setTimeout(() => setCopied((current) => (current === id ? null : current)), 1500)
  }
  return { copied, copy }
}

function CopyBlock({ id, label, text, copy, copied }: { id: string; label: string; text: string } & ReturnType<typeof useCopy>) {
  return (
    <div className="space-y-1.5">
      <p className="text-xs font-medium text-muted-foreground">{label}</p>
      <div className="flex items-start gap-2 rounded-md border bg-muted/40 p-2">
        <code className="min-w-0 flex-1 font-mono text-xs break-all whitespace-pre-wrap">{text}</code>
        <Button variant="ghost" size="icon-xs" aria-label={`Copy ${label}`} onClick={() => void copy(id, text)}>
          <HugeiconsIcon icon={copied === id ? CheckmarkCircle02Icon : Copy01Icon} />
        </Button>
      </div>
    </div>
  )
}

/** Personal API keys for the MCP endpoint. */
export function ApiKeysCard() {
  const keys = useQuery(api.apiKeys.list)
  const createKey = useAction(api.apiKeys.create)
  const revokeKey = useMutation(api.apiKeys.revoke)
  const [name, setName] = useState("")
  const [creating, setCreating] = useState(false)
  const [newKey, setNewKey] = useState<string | null>(null)
  const clipboard = useCopy()

  const endpoint = typeof window === "undefined" ? "/api/mcp" : `${window.location.origin}/api/mcp`
  const shownKey = newKey ?? "oe_YOUR_API_KEY"

  const create = async () => {
    setCreating(true)
    try {
      const { key } = await createKey({ name: name.trim() || "MCP client" })
      setNewKey(key)
      setName("")
    } catch (error) {
      toast.error(errorMessage(error))
    } finally {
      setCreating(false)
    }
  }

  const revoke = async (id: Id<"apiKeys">, keyName: string) => {
    try {
      await revokeKey({ id })
      toast.success(`Revoked "${keyName}"`)
    } catch (error) {
      toast.error(errorMessage(error))
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>API keys &amp; MCP</CardTitle>
        <CardDescription>
          Connect AI assistants such as Claude to your templates through the Model Context Protocol. A key acts as
          you: it can read, create and edit your templates.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <form
          className="flex gap-2"
          onSubmit={(event) => {
            event.preventDefault()
            void create()
          }}
        >
          <Input
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Key name, e.g. Claude Desktop"
            aria-label="Key name"
            className="max-w-sm"
          />
          <Button type="submit" variant="outline" disabled={creating}>
            Create key
          </Button>
        </form>

        {newKey && (
          <div className="space-y-2 rounded-lg border border-primary/30 bg-primary/5 p-3">
            <p className="text-sm font-medium">Copy your new key now. It won’t be shown again.</p>
            <CopyBlock id="key" label="API key" text={newKey} {...clipboard} />
          </div>
        )}

        {keys && keys.length > 0 && (
          <ul className="divide-y rounded-lg border">
            {keys.map((key) => (
              <li key={key._id} className="flex items-center gap-3 px-3 py-2 text-sm">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{key.name}</p>
                  <p className="text-xs text-muted-foreground">
                    <span className="font-mono">{key.prefix}…</span> · created {formatRelative(key.createdAt)} ·{" "}
                    {key.lastUsedAt ? `last used ${formatRelative(key.lastUsedAt)}` : "never used"}
                    {key.hasTeam && " · includes team templates"}
                  </p>
                </div>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`Revoke ${key.name}`}
                  onClick={() => void revoke(key._id, key.name)}
                >
                  <HugeiconsIcon icon={Delete02Icon} />
                </Button>
              </li>
            ))}
          </ul>
        )}

        <div className="space-y-3 border-t pt-4">
          <p className="text-sm font-medium">Connect a client</p>
          <CopyBlock id="endpoint" label="MCP endpoint (Streamable HTTP)" text={endpoint} {...clipboard} />
          <CopyBlock
            id="claude-code"
            label="Claude Code"
            text={`claude mcp add --transport http open-expander ${endpoint} --header "Authorization: Bearer ${shownKey}"`}
            {...clipboard}
          />
          <CopyBlock
            id="json"
            label="JSON config (Claude Desktop, Cursor, …)"
            text={JSON.stringify(
              {
                mcpServers: {
                  "open-expander": {
                    command: "npx",
                    args: ["-y", "mcp-remote", endpoint, "--header", `Authorization: Bearer ${shownKey}`],
                  },
                },
              },
              null,
              2
            )}
            {...clipboard}
          />
          <p className="text-xs text-muted-foreground">
            Keys created while a team is selected can also see templates shared with that team.
          </p>
        </div>
      </CardContent>
    </Card>
  )
}
