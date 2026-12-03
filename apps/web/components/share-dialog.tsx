"use client"

import { useState } from "react"

import { useMutation, useQuery } from "convex/react"
import { toast } from "sonner"

import { errorMessage } from "@/lib/format"
import { useOrganization } from "@clerk/nextjs"
import { Delete02Icon, Mail01Icon, Share08Icon, UserGroupIcon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { api } from "@workspace/backend/convex/_generated/api"
import type { Id } from "@workspace/backend/convex/_generated/dataModel"
import { Button } from "@workspace/ui/components/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@workspace/ui/components/dialog"
import { Field, FieldDescription, FieldLabel } from "@workspace/ui/components/field"
import { Input } from "@workspace/ui/components/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@workspace/ui/components/select"
import { Separator } from "@workspace/ui/components/separator"

type Permission = "view" | "edit"

const PERMISSIONS = [
  { value: "view", label: "View & use" },
  { value: "edit", label: "Edit" },
]

function PermissionSelect({
  value,
  onChange,
  label,
}: {
  value: Permission
  onChange: (value: Permission) => void
  label: string
}) {
  return (
    <Select value={value} onValueChange={(next) => next && onChange(next as Permission)} items={PERMISSIONS}>
      <SelectTrigger size="sm" className="w-40" aria-label={label}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {PERMISSIONS.map((permission) => (
          <SelectItem key={permission.value} value={permission.value}>
            {permission.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

export function ShareDialog({ templateId }: { templateId: Id<"templates"> }) {
  const shares = useQuery(api.shares.listForTemplate, { templateId }) ?? []
  const shareWithTeam = useMutation(api.shares.shareWithTeam)
  const shareWithUser = useMutation(api.shares.shareWithUser)
  const updatePermission = useMutation(api.shares.updatePermission)
  const removeShare = useMutation(api.shares.remove)
  const { organization } = useOrganization()
  const [email, setEmail] = useState("")
  const [emailPermission, setEmailPermission] = useState<Permission>("view")
  const [teamPermission, setTeamPermission] = useState<Permission>("view")

  const teamShare = organization ? shares.find((share) => share.kind === "team" && share.orgId === organization.id) : undefined

  const run = async (task: () => Promise<unknown>, success?: string) => {
    try {
      await task()
      if (success) toast.success(success)
    } catch (error) {
      toast.error(errorMessage(error))
    }
  }

  return (
    <Dialog>
      <DialogTrigger render={<Button variant="outline" size="sm" />}>
        <HugeiconsIcon icon={Share08Icon} data-icon="inline-start" />
        Share{shares.length ? ` (${shares.length})` : ""}
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Share template</DialogTitle>
          <DialogDescription>
            Shared templates appear in other people’s extension and dashboard.
          </DialogDescription>
        </DialogHeader>

        <Field>
          <FieldLabel>With your team</FieldLabel>
          {organization ? (
            <div className="flex items-center gap-2">
              <HugeiconsIcon icon={UserGroupIcon} className="size-4 text-muted-foreground" />
              <span className="flex-1 truncate text-sm">{organization.name}</span>
              <PermissionSelect
                label="Team permission"
                value={teamShare?.permission ?? teamPermission}
                onChange={(permission) =>
                  teamShare
                    ? run(() => updatePermission({ id: teamShare._id, permission }))
                    : setTeamPermission(permission)
                }
              />
              {teamShare ? (
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label="Stop sharing with team"
                  onClick={() => run(() => removeShare({ id: teamShare._id }))}
                >
                  <HugeiconsIcon icon={Delete02Icon} />
                </Button>
              ) : (
                <Button
                  size="sm"
                  onClick={() =>
                    run(
                      () => shareWithTeam({ templateId, orgName: organization.name, permission: teamPermission }),
                      "Shared with your team"
                    )
                  }
                >
                  Share
                </Button>
              )}
            </div>
          ) : (
            <FieldDescription>
              Select a team in the top left (or create one) to share templates with all its members.
            </FieldDescription>
          )}
        </Field>

        <Separator />

        <Field>
          <FieldLabel htmlFor="share-email">With a person</FieldLabel>
          <form
            className="flex items-center gap-2"
            onSubmit={(event) => {
              event.preventDefault()
              void run(async () => {
                await shareWithUser({ templateId, email, permission: emailPermission })
                setEmail("")
              }, "Shared")
            }}
          >
            <Input
              id="share-email"
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="name@company.com"
              className="flex-1"
            />
            <PermissionSelect label="Permission" value={emailPermission} onChange={setEmailPermission} />
            <Button type="submit" size="sm" disabled={!email.trim()}>
              Add
            </Button>
          </form>
        </Field>

        {shares.length > 0 ? (
          <ul className="divide-y rounded-lg border">
            {shares.map((share) => (
              <li key={share._id} className="flex items-center gap-2 px-3 py-2 text-sm">
                <HugeiconsIcon
                  icon={share.kind === "team" ? UserGroupIcon : Mail01Icon}
                  className="size-4 shrink-0 text-muted-foreground"
                />
                <span className="flex-1 truncate">{share.kind === "team" ? share.orgName : share.email}</span>
                <PermissionSelect
                  label="Change permission"
                  value={share.permission}
                  onChange={(permission) => run(() => updatePermission({ id: share._id, permission }))}
                />
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label="Stop sharing"
                  onClick={() => run(() => removeShare({ id: share._id }))}
                >
                  <HugeiconsIcon icon={Delete02Icon} />
                </Button>
              </li>
            ))}
          </ul>
        ) : null}
      </DialogContent>
    </Dialog>
  )
}
