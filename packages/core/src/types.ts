/** A person taking part in a conversation (recipient, sender, CC, BCC). */
export interface Person {
  firstName?: string
  lastName?: string
  name?: string
  email?: string
}

/** Data the host page (Gmail, Outlook, …) exposes to templates. */
export interface PageContext {
  to?: Person[]
  cc?: Person[]
  bcc?: Person[]
  from?: Person
  subject?: string
  url?: string
  title?: string
}

/** The signed-in Open Expander account. */
export interface AccountContext {
  firstName?: string
  lastName?: string
  name?: string
  email?: string
}

export type FormValue = string | number | boolean

export interface RenderContext {
  page?: PageContext
  account?: AccountContext
  /** Current form values, keyed by field name. */
  form?: Record<string, FormValue>
  /** Values read from other tabs, keyed by `tabQueryKey(query)`. */
  tabs?: Record<string, string>
  /** Fixed "now" for deterministic rendering (tests, previews). */
  now?: Date
  /** BCP-47 locale for dates and numbers. Defaults to `en-US`. */
  locale?: string
}

export type FieldType =
  | "text"
  | "number"
  | "email"
  | "tel"
  | "url"
  | "date"
  | "textarea"
  | "select"
  | "checkbox"

export interface SelectOption {
  value: string
  label: string
}

export interface FormField {
  name: string
  label: string
  type: FieldType
  placeholder?: string
  required?: boolean
  defaultValue?: FormValue
  min?: number
  max?: number
  step?: number
  rows?: number
  options?: SelectOption[]
  /** Field only exists inside a hidden block. It is still shown in the form. */
  hidden?: boolean
}

export interface TabQuery {
  /** URL glob, e.g. `*crm.example.com/customers/*`. */
  url: string
  /** CSS selector. When omitted, the whole page text is used. */
  selector?: string
  /** Attribute to read instead of text content. */
  attr?: string
  /** Optional regular expression; the first capture group (or match) is used. */
  match?: string
}

export interface RenderResult {
  html: string
  text: string
  fields: FormField[]
  tabQueries: TabQuery[]
  errors: string[]
}
