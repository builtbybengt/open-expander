"use client"

import { useQuery } from "convex/react"
import Link from "next/link"
import { usePathname, useSearchParams } from "next/navigation"

import { OrganizationSwitcher, useClerk, useUser } from "@clerk/nextjs"
import {
  ArrowUpDownIcon,
  DatabaseIcon,
  Delete02Icon,
  HelpCircleIcon,
  Note01Icon,
  Settings01Icon,
  Tag01Icon,
  UserGroupIcon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { api } from "@workspace/backend/convex/_generated/api"
import { Avatar, AvatarFallback, AvatarImage } from "@workspace/ui/components/avatar"
import { Logo } from "@workspace/ui/components/logo"
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@workspace/ui/components/sidebar"
import { TagDot } from "@workspace/ui/components/tag-badge"

const NAV = [
  { href: "/dashboard", label: "Templates", icon: Note01Icon, exact: true },
  { href: "/dashboard/tags", label: "Tags", icon: Tag01Icon },
  { href: "/dashboard/team", label: "Team & sharing", icon: UserGroupIcon },
  { href: "/dashboard/trash", label: "Trash", icon: Delete02Icon },
  { href: "/dashboard/backups", label: "Backups", icon: DatabaseIcon },
  { href: "/dashboard/settings", label: "Settings", icon: Settings01Icon },
  { href: "/dashboard/help", label: "Template language", icon: HelpCircleIcon },
]

export function AppSidebar() {
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const activeTag = pathname === "/dashboard" ? searchParams.get("tag") : null
  const { openUserProfile } = useClerk()
  const { user } = useUser()
  const tags = useQuery(api.tags.list)
  const templates = useQuery(api.templates.list)

  const countByTag = new Map<string, number>()
  for (const template of templates ?? []) {
    for (const tag of template.tags) countByTag.set(tag._id, (countByTag.get(tag._id) ?? 0) + 1)
  }

  const initials =
    [user?.firstName, user?.lastName]
      .filter(Boolean)
      .map((part) => part![0])
      .join("")
      .toUpperCase() || "?"

  return (
    <Sidebar>
      <SidebarHeader className="flex h-12 justify-center border-b px-4">
        <Link href="/dashboard" aria-label="Open Expander templates">
          <Logo />
        </Link>
      </SidebarHeader>

      <SidebarContent>
        <SidebarGroup className="border-b">
          <OrganizationSwitcher
            hidePersonal={false}
            afterSelectOrganizationUrl="/dashboard"
            afterSelectPersonalUrl="/dashboard"
            appearance={{
              elements: {
                rootBox: "w-full",
                organizationSwitcherTrigger: "w-full justify-between rounded-md border px-2 py-1.5",
              },
            }}
          />
        </SidebarGroup>

        <SidebarGroup>
          <SidebarGroupContent>
            <SidebarMenu>
              {NAV.map((item) => {
                const active = item.exact
                  ? pathname === item.href && !activeTag
                  : pathname.startsWith(item.href)
                return (
                  <SidebarMenuItem key={item.href}>
                    <SidebarMenuButton render={<Link href={item.href} />} isActive={active}>
                      <HugeiconsIcon icon={item.icon} className="size-4" />
                      {item.label}
                    </SidebarMenuButton>
                    {item.exact && templates ? <SidebarMenuBadge>{templates.length}</SidebarMenuBadge> : null}
                  </SidebarMenuItem>
                )
              })}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>

        {tags && tags.length > 0 ? (
          <SidebarGroup>
            <SidebarGroupLabel>Tags</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {tags.map((tag) => (
                  <SidebarMenuItem key={tag._id}>
                    <SidebarMenuButton
                      render={<Link href={`/dashboard?tag=${tag._id}`} />}
                      isActive={activeTag === tag._id}
                    >
                      <TagDot color={tag.color} />
                      <span className="truncate">{tag.name}</span>
                    </SidebarMenuButton>
                    <SidebarMenuBadge>{countByTag.get(tag._id) ?? 0}</SidebarMenuBadge>
                  </SidebarMenuItem>
                ))}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        ) : null}
      </SidebarContent>

      <SidebarFooter className="border-t">
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton className="h-12 gap-3" onClick={() => openUserProfile()}>
              <Avatar>
                <AvatarImage src={user?.imageUrl} alt={user?.fullName ?? ""} />
                <AvatarFallback>{initials}</AvatarFallback>
              </Avatar>
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate text-sm leading-tight font-medium">
                  {user?.fullName ?? "Account"}
                </span>
                <span className="truncate text-xs leading-tight text-sidebar-foreground/50">
                  {user?.primaryEmailAddress?.emailAddress}
                </span>
              </span>
              <HugeiconsIcon icon={ArrowUpDownIcon} className="ml-auto size-4 shrink-0 text-sidebar-foreground/50" />
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
    </Sidebar>
  )
}
