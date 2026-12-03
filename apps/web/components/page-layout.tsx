import type { ComponentPropsWithoutRef, ReactNode } from "react"

import { SidebarTrigger } from "@workspace/ui/components/sidebar"
import { cn } from "@workspace/ui/lib/utils"

type PageLayoutRootProps = ComponentPropsWithoutRef<"div"> & {
  children: ReactNode
}

type PageLayoutHeaderProps = {
  title: string
  description?: string
  className?: string
  /** Buttons shown on the right of the title. */
  actions?: ReactNode
}

type PageLayoutContentProps = {
  children: ReactNode
  className?: string
}

function PageLayoutRoot({ className, children, ...props }: PageLayoutRootProps) {
  return (
    <div className={cn("mx-auto w-full max-w-5xl px-6 py-8", className)} {...props}>
      {children}
    </div>
  )
}

function PageLayoutHeader({ title, description, className, actions }: PageLayoutHeaderProps) {
  return (
    <header className={cn("flex items-start gap-3", className)}>
      <SidebarTrigger className="-ml-1 md:hidden" />
      <div className="min-w-0 flex-1 space-y-1">
        <h1 className="text-2xl font-bold">{title}</h1>
        {description ? <p className="text-sm text-muted-foreground">{description}</p> : null}
      </div>
      {actions ? <div className="flex shrink-0 items-center gap-2">{actions}</div> : null}
    </header>
  )
}

function PageLayoutContent({ children, className }: PageLayoutContentProps) {
  return <section className={cn("pt-6", className)}>{children}</section>
}

type PageLayoutComponent = ((props: PageLayoutRootProps) => React.ReactElement) & {
  Header: typeof PageLayoutHeader
  Content: typeof PageLayoutContent
}

export const PageLayout = Object.assign(PageLayoutRoot, {
  Header: PageLayoutHeader,
  Content: PageLayoutContent,
}) as PageLayoutComponent
