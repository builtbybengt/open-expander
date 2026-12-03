"use client"

import { useQuery } from "convex/react"
import Link from "next/link"

import { PageLayout } from "@/components/page-layout"
import { OrganizationProfile, useClerk, useOrganization } from "@clerk/nextjs"
import { Mail01Icon, Share08Icon, UserGroupIcon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { api } from "@workspace/backend/convex/_generated/api"
import { Badge } from "@workspace/ui/components/badge"
import { Button } from "@workspace/ui/components/button"
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@workspace/ui/components/empty"
import { Kbd } from "@workspace/ui/components/kbd"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@workspace/ui/components/tabs"

const PERMISSION_LABEL = { view: "Can view", edit: "Can edit" } as const

export default function TeamPage() {
  const { organization } = useOrganization()
  const { openCreateOrganization } = useClerk()
  const sharedByMe = useQuery(api.shares.sharedByMe)
  const all = useQuery(api.templates.list)
  const sharedWithMe = (all ?? []).filter((template) => template.access !== "owner")

  return (
    <PageLayout>
      <PageLayout.Header
        title="Team & sharing"
        description="Share templates with your team or individual people, to view or to edit."
      />
      <PageLayout.Content>
        <Tabs defaultValue="shared">
          <TabsList>
            <TabsTrigger value="shared">Shared templates</TabsTrigger>
            <TabsTrigger value="members">Manage team</TabsTrigger>
          </TabsList>

          <TabsContent value="shared" className="space-y-8 pt-4">
            <section className="space-y-3">
              <h2 className="text-sm font-medium">Shared with me</h2>
              {sharedWithMe.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  Nothing yet. Templates shared with your active team or directly with you show up here.
                </p>
              ) : (
                <ul className="divide-y rounded-lg border">
                  {sharedWithMe.map((template) => (
                    <li key={template._id} className="flex items-center gap-3 px-4 py-3">
                      <Link href={`/dashboard/templates/${template._id}`} className="truncate text-sm font-medium hover:underline">
                        {template.title}
                      </Link>
                      {template.shortcut ? <Kbd className="font-mono">{template.shortcut}</Kbd> : null}
                      <span className="ml-auto text-sm text-muted-foreground">by {template.ownerName}</span>
                      <Badge variant="secondary">{template.access === "edit" ? "Can edit" : "Can view"}</Badge>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="space-y-3">
              <h2 className="text-sm font-medium">Shared by me</h2>
              {sharedByMe === undefined || sharedByMe.length === 0 ? (
                <Empty className="border">
                  <EmptyHeader>
                    <EmptyMedia variant="icon">
                      <HugeiconsIcon icon={Share08Icon} />
                    </EmptyMedia>
                    <EmptyTitle>Nothing shared yet</EmptyTitle>
                    <EmptyDescription>Open a template and click “Share”.</EmptyDescription>
                  </EmptyHeader>
                </Empty>
              ) : (
                <ul className="divide-y rounded-lg border">
                  {sharedByMe.map((template) => (
                    <li key={template._id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                      <Link href={`/dashboard/templates/${template._id}`} className="truncate text-sm font-medium hover:underline">
                        {template.title}
                      </Link>
                      <div className="ml-auto flex flex-wrap gap-1.5">
                        {template.shares.map((share) => (
                          <Badge key={share._id} variant="outline">
                            <HugeiconsIcon icon={share.kind === "team" ? UserGroupIcon : Mail01Icon} />
                            {share.kind === "team" ? share.orgName : share.email} · {PERMISSION_LABEL[share.permission]}
                          </Badge>
                        ))}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </TabsContent>

          <TabsContent value="members" className="pt-4">
            {organization ? (
              <OrganizationProfile routing="hash" />
            ) : (
              <Empty className="border">
                <EmptyHeader>
                  <EmptyMedia variant="icon">
                    <HugeiconsIcon icon={UserGroupIcon} />
                  </EmptyMedia>
                  <EmptyTitle>No team selected</EmptyTitle>
                  <EmptyDescription>
                    Create a team and invite colleagues to share templates.
                  </EmptyDescription>
                </EmptyHeader>
                <EmptyContent>
                  <Button onClick={() => openCreateOrganization({ afterCreateOrganizationUrl: "/dashboard/team" })}>
                    Create team
                  </Button>
                </EmptyContent>
              </Empty>
            )}
          </TabsContent>
        </Tabs>
      </PageLayout.Content>
    </PageLayout>
  )
}
