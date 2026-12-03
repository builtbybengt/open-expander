"use client"

import { useState } from "react"

import { useMutation, useQuery } from "convex/react"
import { useTheme } from "next-themes"
import { toast } from "sonner"

import { ApiKeysCard } from "@/components/api-keys-card"
import { PageLayout } from "@/components/page-layout"
import { errorMessage } from "@/lib/format"
import { Cancel01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { api } from "@workspace/backend/convex/_generated/api"
import type { ExpandKey, UserSettings } from "@workspace/core"
import { Button } from "@workspace/ui/components/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@workspace/ui/components/card"
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldGroup,
  FieldLabel,
  FieldTitle,
} from "@workspace/ui/components/field"
import { Input } from "@workspace/ui/components/input"
import { Kbd, KbdGroup } from "@workspace/ui/components/kbd"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@workspace/ui/components/select"
import { Skeleton } from "@workspace/ui/components/skeleton"
import { Switch } from "@workspace/ui/components/switch"

const EXPAND_KEYS = [
  { value: "tab", label: "Tab" },
  { value: "space", label: "Space" },
  { value: "enter", label: "Enter" },
]

const THEMES = [
  { value: "system", label: "System" },
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
]

export default function SettingsPage() {
  const me = useQuery(api.users.me)
  const updateSettings = useMutation(api.users.updateSettings)
  const { theme, setTheme } = useTheme()
  const [site, setSite] = useState("")

  const save = async (settings: Partial<UserSettings>) => {
    try {
      await updateSettings({ settings })
    } catch (error) {
      toast.error(errorMessage(error))
    }
  }

  if (!me) {
    return (
      <PageLayout>
        <PageLayout.Header title="Settings" />
        <PageLayout.Content className="space-y-4">
          <Skeleton className="h-48" />
          <Skeleton className="h-48" />
        </PageLayout.Content>
      </PageLayout>
    )
  }

  const { settings } = me

  return (
    <PageLayout>
      <PageLayout.Header
        title="Settings"
        description="Applies to the extension on every browser and device you’re signed in on."
      />
      <PageLayout.Content className="space-y-6">
        <Card>
          <CardHeader>
            <CardTitle>Inserting</CardTitle>
            <CardDescription>How templates are triggered in text fields.</CardDescription>
          </CardHeader>
          <CardContent>
            <FieldGroup>
              <Field orientation="horizontal">
                <FieldContent>
                  <FieldTitle>Expand shortcuts with</FieldTitle>
                  <FieldDescription>Type a shortcut and press this key, e.g. “/hi” + Tab.</FieldDescription>
                </FieldContent>
                <Select
                  value={settings.expandKey}
                  onValueChange={(value) => value && save({ expandKey: value as ExpandKey })}
                  items={EXPAND_KEYS}
                >
                  <SelectTrigger className="w-36" aria-label="Expand key">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {EXPAND_KEYS.map((key) => (
                      <SelectItem key={key.value} value={key.value}>
                        {key.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
              <Field orientation="horizontal">
                <FieldContent>
                  <FieldTitle>Search dialog</FieldTitle>
                  <FieldDescription>Opens template search in the focused text field.</FieldDescription>
                </FieldContent>
                <KbdGroup>
                  <Kbd>Ctrl</Kbd>
                  <span className="text-muted-foreground">+</span>
                  <Kbd>Space</Kbd>
                </KbdGroup>
              </Field>
              <SwitchField
                id="bubble"
                title="Floating button in text fields"
                description="A small button at the edge of the focused field that opens search."
                checked={settings.bubbleEnabled}
                onChange={(bubbleEnabled) => save({ bubbleEnabled })}
              />
              <SwitchField
                id="context-menu"
                title="Right-click menu"
                description="Shows recently used templates in the context menu."
                checked={settings.contextMenuEnabled}
                onChange={(contextMenuEnabled) => save({ contextMenuEnabled })}
              />
              <SwitchField
                id="gmail-sidebar"
                title="Gmail sidebar"
                description="Template list on the right edge of Gmail."
                checked={settings.gmailSidebarEnabled}
                onChange={(gmailSidebarEnabled) => save({ gmailSidebarEnabled })}
              />
            </FieldGroup>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Blocked sites</CardTitle>
            <CardDescription>The extension stays inactive on these sites. Subdomains are included.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <form
              className="flex gap-2"
              onSubmit={(event) => {
                event.preventDefault()
                if (!site.trim()) return
                void save({ blocklist: [...settings.blocklist, site] })
                setSite("")
              }}
            >
              <Input
                value={site}
                onChange={(event) => setSite(event.target.value)}
                placeholder="bank.com or *.internal.company.com"
                aria-label="Block a site"
                className="max-w-sm"
              />
              <Button type="submit" variant="outline" disabled={!site.trim()}>
                Block
              </Button>
            </form>
            {settings.blocklist.length > 0 ? (
              <ul className="divide-y rounded-lg border">
                {settings.blocklist.map((entry) => (
                  <li key={entry} className="flex items-center gap-2 px-3 py-1.5 font-mono text-sm">
                    <span className="flex-1 truncate">{entry}</span>
                    <Button
                      variant="ghost"
                      size="icon-xs"
                      aria-label={`Unblock ${entry}`}
                      onClick={() => save({ blocklist: settings.blocklist.filter((item) => item !== entry) })}
                    >
                      <HugeiconsIcon icon={Cancel01Icon} />
                    </Button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted-foreground">No blocked sites.</p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Appearance</CardTitle>
          </CardHeader>
          <CardContent>
            <Field orientation="horizontal">
              <FieldContent>
                <FieldTitle>Theme</FieldTitle>
                <FieldDescription>Press “D” anytime to switch between light and dark.</FieldDescription>
              </FieldContent>
              <Select value={theme ?? "system"} onValueChange={(value) => value && setTheme(String(value))} items={THEMES}>
                <SelectTrigger className="w-36" aria-label="Theme">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {THEMES.map((item) => (
                    <SelectItem key={item.value} value={item.value}>
                      {item.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          </CardContent>
        </Card>

        <ApiKeysCard />
      </PageLayout.Content>
    </PageLayout>
  )
}

function SwitchField({
  id,
  title,
  description,
  checked,
  onChange,
}: {
  id: string
  title: string
  description: string
  checked: boolean
  onChange: (checked: boolean) => void
}) {
  return (
    <Field orientation="horizontal">
      <FieldContent>
        <FieldLabel htmlFor={id}>{title}</FieldLabel>
        <FieldDescription>{description}</FieldDescription>
      </FieldContent>
      <Switch id={id} checked={checked} onCheckedChange={(value) => onChange(Boolean(value))} />
    </Field>
  )
}
