import Link from "next/link"

import { Show } from "@clerk/nextjs"
import {
  CursorTextIcon,
  FlashIcon,
  Mail01Icon,
  TextIcon,
  UserGroupIcon,
  Tag01Icon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { Button } from "@workspace/ui/components/button"
import { Kbd } from "@workspace/ui/components/kbd"
import { Logo, LogoIcon } from "@workspace/ui/components/logo"

const FEATURES = [
  {
    icon: FlashIcon,
    title: "Shortcut + Tab",
    text: "In any text field. Or Ctrl + Space to search, right-click for recently used templates.",
  },
  {
    icon: CursorTextIcon,
    title: "Variables & forms",
    text: "Recipient, subject, dates, conditions and form fields, with a live preview before inserting.",
  },
  {
    icon: Mail01Icon,
    title: "Email actions",
    text: "Set the subject, To/CC/BCC, sender alias and attachments in Gmail and Outlook automatically.",
  },
  {
    icon: TextIcon,
    title: "Rich Text",
    text: "Fonts, colors, tables, links, images and emojis, exactly how the email should look.",
  },
  {
    icon: Tag01Icon,
    title: "Stay organized",
    text: "Colored tags, a trash and nightly backups. Synced across all browsers and devices.",
  },
  {
    icon: UserGroupIcon,
    title: "For teams",
    text: "Share templates with your team or individual people, to view or to edit.",
  },
]

export default function HomePage() {
  return (
    <div className="flex min-h-svh flex-col">
      <header className="border-b">
        <div className="mx-auto flex h-14 w-full max-w-5xl items-center justify-between px-6">
          <Logo />
          <nav className="flex items-center gap-2">
            <Show when="signed-out">
              <Button variant="ghost" render={<Link href="/sign-in" />}>
                Sign in
              </Button>
              <Button render={<Link href="/sign-up" />}>Get started free</Button>
            </Show>
            <Show when="signed-in">
              <Button render={<Link href="/dashboard" />}>Go to dashboard</Button>
            </Show>
          </nav>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-16 px-6 py-16">
        <section className="flex flex-col items-start gap-6">
          <LogoIcon className="size-16" />
          <h1 className="max-w-2xl text-4xl font-bold tracking-tight text-balance">
            Write it once. Paste it everywhere.
          </h1>
          <p className="max-w-xl text-lg text-muted-foreground">
            Open Expander turns short abbreviations into finished text, with variables, forms and email actions. In
            your browser, on any website, for you and your team.
          </p>
          <div className="flex items-center gap-3">
            <Button size="lg" render={<Link href="/dashboard" />}>
              Create templates
            </Button>
            <span className="text-sm text-muted-foreground">
              Then type: <Kbd className="font-mono">/hi</Kbd> + <Kbd>Tab</Kbd>
            </span>
          </div>
        </section>

        <section className="grid gap-px overflow-hidden rounded-xl border bg-border sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((feature) => (
            <div key={feature.title} className="space-y-2 bg-background p-6">
              <HugeiconsIcon icon={feature.icon} className="size-5 text-primary" />
              <h2 className="font-semibold">{feature.title}</h2>
              <p className="text-sm text-muted-foreground">{feature.text}</p>
            </div>
          ))}
        </section>
      </main>

      <footer className="border-t py-6 text-center text-sm text-muted-foreground">
        Chrome · Firefox · Safari · Edge · Opera
      </footer>
    </div>
  )
}
