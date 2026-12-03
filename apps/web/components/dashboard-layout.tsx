"use client"

import { Suspense } from "react"

import { AppSidebar } from "@/components/app-sidebar"
import { UserSync } from "@/components/user-sync"
import { SidebarInset, SidebarProvider } from "@workspace/ui/components/sidebar"

export function DashboardLayout({ children }: { children: React.ReactNode }) {
  return (
    <SidebarProvider defaultOpen>
      <UserSync />
      <Suspense fallback={null}>
        <AppSidebar />
      </Suspense>
      <SidebarInset>{children}</SidebarInset>
    </SidebarProvider>
  )
}
