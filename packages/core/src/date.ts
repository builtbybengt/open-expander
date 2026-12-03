/**
 * Small, dependency-free date formatting.
 *
 * Tokens: YYYY YY MMMM MMM MM M DD D dddd ddd HH H hh h mm m ss s A a W
 * Text in [brackets] is output literally.
 */

const TOKEN =
  /\[([^\]]*)\]|YYYY|YY|MMMM|MMM|MM|M|DD|D|dddd|ddd|HH|H|hh|h|mm|m|ss|s|A|a|W/g

function pad(value: number, length = 2): string {
  return String(value).padStart(length, "0")
}

function isoWeek(date: Date): number {
  const d = new Date(
    Date.UTC(date.getFullYear(), date.getMonth(), date.getDate())
  )
  const day = d.getUTCDay() || 7
  d.setUTCDate(d.getUTCDate() + 4 - day)
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1))
  return Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7)
}

export function formatDate(
  date: Date,
  format = "DD.MM.YYYY",
  locale = "de-DE"
): string {
  if (Number.isNaN(date.getTime())) return ""
  const name = (options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(locale, options).format(date)

  return format.replace(TOKEN, (token, literal: string | undefined) => {
    if (literal !== undefined) return literal
    const hours = date.getHours()
    switch (token) {
      case "YYYY":
        return String(date.getFullYear())
      case "YY":
        return pad(date.getFullYear() % 100)
      case "MMMM":
        return name({ month: "long" })
      case "MMM":
        return name({ month: "short" })
      case "MM":
        return pad(date.getMonth() + 1)
      case "M":
        return String(date.getMonth() + 1)
      case "DD":
        return pad(date.getDate())
      case "D":
        return String(date.getDate())
      case "dddd":
        return name({ weekday: "long" })
      case "ddd":
        return name({ weekday: "short" })
      case "HH":
        return pad(hours)
      case "H":
        return String(hours)
      case "hh":
        return pad(hours % 12 || 12)
      case "h":
        return String(hours % 12 || 12)
      case "mm":
        return pad(date.getMinutes())
      case "m":
        return String(date.getMinutes())
      case "ss":
        return pad(date.getSeconds())
      case "s":
        return String(date.getSeconds())
      case "A":
        return hours < 12 ? "AM" : "PM"
      case "a":
        return hours < 12 ? "am" : "pm"
      case "W":
        return String(isoWeek(date))
      default:
        return token
    }
  })
}

/**
 * Shift a date by an offset like `+3d`, `-1w 2h`, `1M`.
 * Units: y (years), M (months), w (weeks), d (days), h (hours), m (minutes).
 * `bd` adds business days (Mon–Fri).
 */
export function shiftDate(date: Date, offset: string): Date {
  const result = new Date(date.getTime())
  const parts = offset.matchAll(/([+-]?\d+)\s*(bd|y|M|w|d|h|m)/g)
  for (const [, rawAmount, unit] of parts) {
    const amount = Number(rawAmount)
    switch (unit) {
      case "y":
        result.setFullYear(result.getFullYear() + amount)
        break
      case "M":
        result.setMonth(result.getMonth() + amount)
        break
      case "w":
        result.setDate(result.getDate() + amount * 7)
        break
      case "d":
        result.setDate(result.getDate() + amount)
        break
      case "bd": {
        const step = amount < 0 ? -1 : 1
        let remaining = Math.abs(amount)
        while (remaining > 0) {
          result.setDate(result.getDate() + step)
          const day = result.getDay()
          if (day !== 0 && day !== 6) remaining--
        }
        break
      }
      case "h":
        result.setHours(result.getHours() + amount)
        break
      case "m":
        result.setMinutes(result.getMinutes() + amount)
        break
    }
  }
  return result
}

/** Parse ISO dates (`2026-12-03`), German dates (`03.12.2026`) and timestamps. */
export function parseDate(value: unknown): Date | null {
  if (value instanceof Date) return value
  if (typeof value === "number") return new Date(value)
  if (typeof value !== "string" || value.trim() === "") return null
  const trimmed = value.trim()
  const german = /^(\d{1,2})\.(\d{1,2})\.(\d{2,4})$/.exec(trimmed)
  if (german) {
    const year = Number(german[3])
    return new Date(
      year < 100 ? 2000 + year : year,
      Number(german[2]) - 1,
      Number(german[1])
    )
  }
  const isoDate = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed)
  if (isoDate) {
    return new Date(
      Number(isoDate[1]),
      Number(isoDate[2]) - 1,
      Number(isoDate[3])
    )
  }
  const parsed = new Date(trimmed)
  return Number.isNaN(parsed.getTime()) ? null : parsed
}
