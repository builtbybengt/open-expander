import { useEffect, useState } from "react"

import { LogoIcon } from "@workspace/ui/components/logo"

import type { EditableElement } from "@/lib/editable"

import { openSearch } from "./controller"

const SIZE = 22

/** Small floating button in the bottom-right corner of the focused field. */
export function Bubble({ target }: { target: EditableElement }) {
  const [rect, setRect] = useState(() => target.getBoundingClientRect())

  useEffect(() => {
    let frame = 0
    const update = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => setRect(target.getBoundingClientRect()))
    }
    update()
    const observer = new ResizeObserver(update)
    observer.observe(target)
    window.addEventListener("scroll", update, true)
    window.addEventListener("resize", update)
    return () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
      window.removeEventListener("scroll", update, true)
      window.removeEventListener("resize", update)
    }
  }, [target])

  // Tiny or off-screen fields get no bubble.
  if (rect.width < 80 || rect.height < 18 || rect.bottom < 0 || rect.top > window.innerHeight) return null

  const top = Math.min(rect.bottom - SIZE - 4, window.innerHeight - SIZE - 4)
  const left = Math.min(rect.right - SIZE - 4, window.innerWidth - SIZE - 4)

  return (
    <button
      type="button"
      title="Textbaustein einfügen (Strg+Leertaste)"
      aria-label="Textbaustein einfügen"
      // Keep focus (and caret) in the page's field.
      onMouseDown={(event) => event.preventDefault()}
      onClick={() => openSearch()}
      className="pointer-events-auto fixed flex items-center justify-center rounded-md border border-border bg-background/90 p-0.5 opacity-70 transition-opacity hover:opacity-100 focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-ring"
      style={{ top, left, width: SIZE, height: SIZE }}
    >
      <LogoIcon className="size-4" />
    </button>
  )
}
