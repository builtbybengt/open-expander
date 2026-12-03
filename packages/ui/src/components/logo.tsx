import { useId } from "react"

import { cn } from "@workspace/ui/lib/utils"

/** Brand blue. Only used inside the logo. */
const BRAND = "#1468FF"

interface LogoIconProps {
  className?: string
  /** Render in `currentColor` for monochrome use. */
  uniColor?: boolean
}

/** The mark: a text cursor with motion lines. */
function LogoIcon({ className, uniColor }: LogoIconProps) {
  const gradientId = useId()
  const color = uniColor ? "currentColor" : BRAND
  return (
    <svg
      viewBox="420 226 540 540"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={gradientId} x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stopColor={color} stopOpacity="0" />
          <stop offset="1" stopColor={color} stopOpacity="0.45" />
        </linearGradient>
      </defs>
      <rect x="440" y="378" width="304" height="50" rx="25" fill={`url(#${gradientId})`} />
      <rect x="505" y="465" width="239" height="50" rx="25" fill={`url(#${gradientId})`} />
      <rect x="585" y="552" width="159" height="50" rx="25" fill={`url(#${gradientId})`} />
      <g stroke={color} strokeWidth="46" strokeLinecap="round" strokeLinejoin="round">
        <path d="M702 317H732Q807 317 807 397V595Q807 675 732 675H702" />
        <path d="M912 317H882Q807 317 807 397V595Q807 675 882 675H912" />
      </g>
    </svg>
  )
}

interface LogoProps {
  className?: string
}

/** Mark plus wordmark. */
function Logo({ className }: LogoProps) {
  return (
    <span className={cn("inline-flex items-center gap-2", className)}>
      <LogoIcon className="size-7 shrink-0" />
      <span className="text-base font-semibold tracking-tight text-foreground">
        Open Expander
      </span>
    </span>
  )
}

export { Logo, LogoIcon }
