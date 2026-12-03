import type { Person } from "./types"

export interface NormalizedPerson {
  firstName: string
  lastName: string
  name: string
  email: string
}

function capitalize(value: string) {
  return value.charAt(0).toUpperCase() + value.slice(1)
}

/**
 * Fill in missing name parts. "Max Mustermann <max@x.de>" and
 * "max.mustermann@x.de" both become { firstName: "Max", lastName: "Mustermann" }.
 */
export function normalizePerson(person?: Person | null): NormalizedPerson {
  let { firstName = "", lastName = "", name = "", email = "" } = person ?? {}
  name = name.trim()
  email = email.trim()

  const angle = /^(.*?)\s*<([^>]+)>$/.exec(name)
  if (angle) {
    name = angle[1]!.replace(/^"|"$/g, "").trim()
    email = email || angle[2]!.trim()
  }
  if (!email && /^[^\s@]+@[^\s@]+$/.test(name)) {
    email = name
    name = ""
  }

  if (name.includes(",") && !firstName && !lastName) {
    // "Mustermann, Max"
    const [last, first] = name.split(",").map((part) => part.trim())
    firstName = first ?? ""
    lastName = last ?? ""
    name = [firstName, lastName].filter(Boolean).join(" ")
  }

  if (!name && (firstName || lastName)) {
    name = [firstName, lastName].filter(Boolean).join(" ")
  }

  if (name && !firstName && !lastName) {
    const parts = name.split(/\s+/)
    firstName = parts[0] ?? ""
    lastName = parts.length > 1 ? parts.slice(1).join(" ") : ""
  }

  if (!name && email) {
    const local = email.split("@")[0] ?? ""
    const parts = local.split(/[._-]+/).filter((part) => /^[a-zäöüß]+$/i.test(part))
    if (parts.length >= 1 && parts.length <= 3) {
      firstName = capitalize(parts[0]!)
      lastName = parts.slice(1).map(capitalize).join(" ")
      name = [firstName, lastName].filter(Boolean).join(" ")
    }
  }

  return { firstName, lastName, name, email }
}

export interface PersonList extends NormalizedPerson {
  /** All names, comma-separated. */
  all: string
  /** All first names, joined with commas and "und". */
  firstNames: string
  /** All e-mail addresses, comma-separated. */
  emails: string
  count: number
}

export function personList(people?: Person[] | null, conjunction = "und"): PersonList {
  const normalized = (people ?? []).map(normalizePerson).filter((p) => p.name || p.email)
  const first = normalized[0] ?? { firstName: "", lastName: "", name: "", email: "" }
  const firsts = normalized.map((p) => p.firstName || p.name || p.email)
  const firstNames =
    firsts.length <= 1
      ? (firsts[0] ?? "")
      : `${firsts.slice(0, -1).join(", ")} ${conjunction} ${firsts[firsts.length - 1]}`
  return {
    ...first,
    all: normalized.map((p) => p.name || p.email).join(", "),
    firstNames,
    emails: normalized.map((p) => p.email).filter(Boolean).join(", "),
    count: normalized.length,
  }
}

/** Split "a@x.de, Max <b@y.de>; c@z.de" into individual addresses. */
export function splitAddresses(value: string): string[] {
  return value
    .split(/[,;\n]/)
    .map((part) => part.trim())
    .filter(Boolean)
}
