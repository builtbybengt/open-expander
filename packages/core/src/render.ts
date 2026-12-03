import { formatDate, parseDate, shiftDate } from "./date"
import { escapeHtml, htmlToText, textToHtml } from "./html"
import { parseTemplate, type Args, type Expr, type Filter, type Node } from "./parser"
import { normalizePerson, personList } from "./person"
import type {
  FieldType,
  FormField,
  FormValue,
  RenderContext,
  RenderResult,
  SelectOption,
  TabQuery,
} from "./types"

export type RenderMode = "html" | "text"

export interface RenderOptions {
  mode?: RenderMode
  /** Wrap unresolved tags in `<mark>` (preview only). */
  highlightErrors?: boolean
}

export function tabQueryKey(query: TabQuery): string {
  return JSON.stringify([query.url, query.selector ?? "", query.attr ?? "", query.match ?? ""])
}

interface State {
  ctx: RenderContext
  scope: Record<string, unknown>
  mode: RenderMode
  highlightErrors: boolean
  fields: Map<string, FormField>
  tabQueries: Map<string, TabQuery>
  errors: string[]
  locale: string
  now: Date
  fieldCounter: number
}

export const DEFAULT_LOCALE = "en-US"

function buildScope(ctx: RenderContext): Record<string, unknown> {
  const page = ctx.page ?? {}
  const conjunction = (ctx.locale ?? DEFAULT_LOCALE).startsWith("de") ? "und" : "and"
  let host = ""
  try {
    host = page.url ? new URL(page.url).hostname : ""
  } catch {
    host = ""
  }
  return {
    to: personList(page.to, conjunction),
    cc: personList(page.cc, conjunction),
    bcc: personList(page.bcc, conjunction),
    from: normalizePerson(page.from),
    subject: page.subject ?? "",
    account: normalizePerson(ctx.account),
    site: { url: page.url ?? "", title: page.title ?? "", host },
    form: ctx.form ?? {},
  }
}

export function renderTemplate(
  source: string,
  ctx: RenderContext = {},
  options: RenderOptions = {}
): RenderResult {
  const mode = options.mode ?? "html"
  const state: State = {
    ctx,
    scope: buildScope(ctx),
    mode,
    highlightErrors: options.highlightErrors ?? false,
    fields: new Map(),
    tabQueries: new Map(),
    errors: [],
    locale: ctx.locale ?? DEFAULT_LOCALE,
    now: ctx.now ?? new Date(),
    fieldCounter: 0,
  }
  const nodes = parseTemplate(source, mode)
  const output = renderNodes(nodes, state)
  const html = mode === "html" ? output : textToHtml(output)
  const text = mode === "html" ? htmlToText(output) : output
  return {
    html,
    text,
    fields: [...state.fields.values()],
    tabQueries: [...state.tabQueries.values()],
    errors: state.errors,
  }
}

/** Collect the form fields a template asks for (using default values). */
export function extractFields(source: string, ctx: RenderContext = {}): FormField[] {
  return renderTemplate(source, ctx).fields
}

/* ------------------------------------------------------------------ */
/*  Nodes                                                              */
/* ------------------------------------------------------------------ */

function renderNodes(nodes: Node[], state: State): string {
  let out = ""
  for (const node of nodes) out += renderNode(node, state)
  return out
}

function renderNode(node: Node, state: State): string {
  switch (node.type) {
    case "text":
      return node.value
    case "output": {
      const value = applyFilters(evaluate(node.expr, state), node.filters, state)
      return emit(value, state)
    }
    case "helper":
      return renderHelper(node.name, node.args, node.filters, state)
    case "if": {
      for (const branch of node.branches) {
        if (truthy(evaluate(branch.condition, state))) {
          return renderNodes(branch.body, state)
        }
      }
      return renderNodes(node.otherwise, state)
    }
    case "block":
      return renderBlock(node.name, node.args, node.body, state)
    case "error":
      state.errors.push(`${node.message}: ${node.source}`)
      if (!state.highlightErrors) return ""
      return state.mode === "html"
        ? `<mark title="${escapeHtml(node.message)}">${node.source}</mark>`
        : node.source
  }
}

function emit(value: unknown, state: State, alreadyHtml = false): string {
  const text = stringify(value, state)
  if (state.mode === "text" || alreadyHtml) return text
  return textToHtml(text)
}

/* ------------------------------------------------------------------ */
/*  Helpers                                                            */
/* ------------------------------------------------------------------ */

function arg(args: Args, state: State, name: string, position?: number): unknown {
  const named = args.named[name]
  if (named) return evaluate(named, state)
  if (position !== undefined && args.positional[position]) {
    return evaluate(args.positional[position]!, state)
  }
  return undefined
}

function argString(args: Args, state: State, name: string, position?: number) {
  const value = arg(args, state, name, position)
  return value === undefined || value === null ? undefined : String(value)
}

function argNumber(args: Args, state: State, name: string) {
  const value = arg(args, state, name)
  if (value === undefined || value === null || value === "") return undefined
  const number = Number(value)
  return Number.isFinite(number) ? number : undefined
}

function fieldName(args: Args, state: State): string {
  const name =
    argString(args, state, "name") ?? argString(args, state, "id") ?? argString(args, state, "name", 0)
  if (name) return name
  state.fieldCounter += 1
  return `feld${state.fieldCounter}`
}

function registerField(state: State, field: FormField): FormField {
  const existing = state.fields.get(field.name)
  if (existing) {
    // A later occurrence may add details (e.g. options) the first lacked.
    for (const [key, value] of Object.entries(field)) {
      if ((existing as unknown as Record<string, unknown>)[key] === undefined) {
        ;(existing as unknown as Record<string, unknown>)[key] = value
      }
    }
    return existing
  }
  state.fields.set(field.name, field)
  return field
}

function fieldValue(state: State, field: FormField): FormValue {
  const value = state.ctx.form?.[field.name]
  if (value !== undefined) return value
  return field.defaultValue ?? (field.type === "checkbox" ? false : "")
}

const INPUT_TYPES: FieldType[] = ["text", "number", "email", "tel", "url", "date"]

function renderHelper(name: string, args: Args, filters: Filter[], state: State): string {
  switch (name) {
    case "date":
    case "time": {
      const fallbackFormat = name === "time" ? "HH:mm" : "DD.MM.YYYY"
      const format = argString(args, state, "format", 0) ?? fallbackFormat
      const sourceValue = arg(args, state, "date") ?? arg(args, state, "from")
      let date = sourceValue !== undefined ? parseDate(sourceValue) : new Date(state.now.getTime())
      if (!date) return ""
      const shift = argString(args, state, "add") ?? argString(args, state, "shift")
      if (shift) date = shiftDate(date, shift)
      const locale = argString(args, state, "locale") ?? state.locale
      return emit(applyFilters(formatDate(date, format, locale), filters, state), state)
    }

    case "input": {
      const requested = (argString(args, state, "type") ?? "text") as FieldType
      const type = INPUT_TYPES.includes(requested) ? requested : "text"
      const defaultRaw = arg(args, state, "value") ?? arg(args, state, "default")
      const name = fieldName(args, state)
      const field = registerField(state, {
        name,
        label: argString(args, state, "label") ?? name,
        type,
        placeholder: argString(args, state, "placeholder"),
        required: truthy(arg(args, state, "required")),
        defaultValue:
          defaultRaw === undefined
            ? undefined
            : type === "number" && defaultRaw !== ""
              ? Number(defaultRaw)
              : String(defaultRaw),
        min: argNumber(args, state, "min"),
        max: argNumber(args, state, "max"),
        step: argNumber(args, state, "step"),
      })
      let value: unknown = fieldValue(state, field)
      if (field.type === "date" && value) {
        const format = argString(args, state, "format") ?? "DD.MM.YYYY"
        const parsed = parseDate(value)
        value = parsed ? formatDate(parsed, format, state.locale) : value
      }
      return emit(applyFilters(value, filters, state), state)
    }

    case "textarea": {
      const name = fieldName(args, state)
      const field = registerField(state, {
        name,
        label: argString(args, state, "label") ?? name,
        type: "textarea",
        placeholder: argString(args, state, "placeholder"),
        required: truthy(arg(args, state, "required")),
        defaultValue: argString(args, state, "value") ?? argString(args, state, "default"),
        rows: argNumber(args, state, "rows"),
      })
      return emit(applyFilters(fieldValue(state, field), filters, state), state)
    }

    case "select": {
      const options = parseOptionList(argString(args, state, "options") ?? "")
      const name = fieldName(args, state)
      const field = registerField(state, {
        name,
        label: argString(args, state, "label") ?? name,
        type: "select",
        required: truthy(arg(args, state, "required")),
        options,
        defaultValue: argString(args, state, "value") ?? argString(args, state, "default") ?? options[0]?.value,
      })
      return emit(applyFilters(fieldValue(state, field), filters, state), state)
    }

    case "checkbox": {
      const name = fieldName(args, state)
      registerField(state, {
        name,
        label: argString(args, state, "label") ?? name,
        type: "checkbox",
        defaultValue: truthy(arg(args, state, "checked")) || truthy(arg(args, state, "value")),
      })
      return ""
    }

    case "tab": {
      const url = argString(args, state, "url", 0)
      if (!url) {
        state.errors.push('"tab" needs a URL, e.g. {{tab url="*crm.example.com*"}}')
        return ""
      }
      const query: TabQuery = {
        url,
        selector: argString(args, state, "selector", 1),
        attr: argString(args, state, "attr"),
        match: argString(args, state, "match"),
      }
      const key = tabQueryKey(query)
      state.tabQueries.set(key, query)
      const value = state.ctx.tabs?.[key] ?? argString(args, state, "fallback") ?? ""
      return emit(applyFilters(value, filters, state), state)
    }

    case "option":
      state.errors.push('"option" is only allowed inside {{#select}}')
      return ""

    default:
      return ""
  }
}

function parseOptionList(raw: string): SelectOption[] {
  return raw
    .split(/[,;|]/)
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      const [value, label] = part.split("=").map((piece) => piece.trim())
      return { value: value!, label: label || value! }
    })
}

/* ------------------------------------------------------------------ */
/*  Blocks                                                             */
/* ------------------------------------------------------------------ */

function renderBlock(name: string, args: Args, body: Node[], state: State): string {
  switch (name) {
    case "hidden":
      // Render for side effects (field registration) only.
      renderNodes(body, state)
      return ""

    case "checkbox": {
      const name = fieldName(args, state)
      const field = registerField(state, {
        name,
        label: argString(args, state, "label") ?? name,
        type: "checkbox",
        defaultValue: truthy(arg(args, state, "checked")),
      })
      return truthy(fieldValue(state, field)) ? renderNodes(body, state) : ""
    }

    case "select": {
      const options: SelectOption[] = []
      let selected: string | undefined
      for (const child of body) {
        if (child.type === "helper" && child.name === "option") {
          const value =
            argString(child.args, state, "value", 0) ?? argString(child.args, state, "label") ?? ""
          const label = argString(child.args, state, "label") ?? argString(child.args, state, "label", 1) ?? value
          options.push({ value, label })
          if (truthy(arg(child.args, state, "selected"))) selected = value
        }
      }
      const name = fieldName(args, state)
      const field = registerField(state, {
        name,
        label: argString(args, state, "label") ?? name,
        type: "select",
        required: truthy(arg(args, state, "required")),
        options,
        defaultValue: argString(args, state, "value") ?? selected ?? options[0]?.value,
      })
      return emit(fieldValue(state, field), state)
    }

    default:
      return renderNodes(body, state)
  }
}

/* ------------------------------------------------------------------ */
/*  Expressions                                                        */
/* ------------------------------------------------------------------ */

function lookup(path: string[], state: State): unknown {
  const [head, ...rest] = path
  if (!head) return undefined
  let current: unknown
  if (head in state.scope) {
    current = state.scope[head]
  } else {
    // Bare field ids: {{kunde}} is the same as {{form.kunde}}.
    const form = state.ctx.form ?? {}
    current = head in form ? form[head] : state.fields.has(head) ? fieldValue(state, state.fields.get(head)!) : undefined
  }
  for (const segment of rest) {
    if (current === null || current === undefined) return undefined
    current = (current as Record<string, unknown>)[segment]
  }
  return current
}

function evaluate(expr: Expr, state: State): unknown {
  switch (expr.type) {
    case "literal":
      return expr.value
    case "path":
      return lookup(expr.path, state)
    case "not":
      return !truthy(evaluate(expr.expr, state))
    case "binary": {
      if (expr.op === "or") {
        const left = evaluate(expr.left, state)
        return truthy(left) ? left : evaluate(expr.right, state)
      }
      if (expr.op === "and") {
        const left = evaluate(expr.left, state)
        return truthy(left) ? evaluate(expr.right, state) : left
      }
      return compare(expr.op, evaluate(expr.left, state), evaluate(expr.right, state))
    }
  }
}

function asNumber(value: unknown): number | null {
  if (typeof value === "number") return value
  if (typeof value === "string" && value.trim() !== "") {
    const number = Number(value.replace(",", "."))
    return Number.isFinite(number) ? number : null
  }
  return null
}

function compare(op: string, left: unknown, right: unknown): boolean {
  const leftNumber = asNumber(left)
  const rightNumber = asNumber(right)
  const numeric = leftNumber !== null && rightNumber !== null
  const leftText = String(left ?? "").toLowerCase()
  const rightText = String(right ?? "").toLowerCase()
  switch (op) {
    case "==":
      return numeric ? leftNumber === rightNumber : leftText === rightText
    case "!=":
      return numeric ? leftNumber !== rightNumber : leftText !== rightText
    case ">":
      return numeric ? leftNumber > rightNumber : leftText > rightText
    case "<":
      return numeric ? leftNumber < rightNumber : leftText < rightText
    case ">=":
      return numeric ? leftNumber >= rightNumber : leftText >= rightText
    case "<=":
      return numeric ? leftNumber <= rightNumber : leftText <= rightText
    case "contains":
      return leftText.includes(rightText)
    case "startsWith":
      return leftText.startsWith(rightText)
    case "endsWith":
      return leftText.endsWith(rightText)
    default:
      return false
  }
}

export function truthy(value: unknown): boolean {
  if (value === undefined || value === null || value === false) return false
  if (typeof value === "number") return value !== 0
  if (typeof value === "string") {
    const trimmed = value.trim().toLowerCase()
    return trimmed !== "" && trimmed !== "false" && trimmed !== "0" && trimmed !== "nein"
  }
  if (typeof value === "object" && "name" in (value as object)) {
    return truthy((value as { name?: unknown }).name) || truthy((value as { email?: unknown }).email)
  }
  return true
}

function stringify(value: unknown, state: State): string {
  if (value === undefined || value === null) return ""
  if (typeof value === "boolean") {
    const german = state.locale.startsWith("de")
    return value ? (german ? "Ja" : "Yes") : ""
  }
  if (typeof value === "object") {
    const person = value as { name?: string; email?: string }
    return person.name || person.email || ""
  }
  return String(value)
}

/* ------------------------------------------------------------------ */
/*  Filters                                                            */
/* ------------------------------------------------------------------ */

function applyFilters(value: unknown, filters: Filter[], state: State): unknown {
  let current = value
  for (const filter of filters) {
    const args = filter.args.map((expr) => evaluate(expr, state))
    current = applyFilter(filter.name, current, args, state)
  }
  return current
}

function applyFilter(name: string, value: unknown, args: unknown[], state: State): unknown {
  const text = stringify(value, state)
  switch (name) {
    case "default":
    case "fallback":
      return truthy(value) ? value : args[0]
    case "upper":
      return text.toLocaleUpperCase(state.locale)
    case "lower":
      return text.toLocaleLowerCase(state.locale)
    case "capitalize":
      return text.charAt(0).toLocaleUpperCase(state.locale) + text.slice(1)
    case "title":
      return text.replace(/(^|[\s-])(\p{L})/gu, (_m, sep: string, char: string) => sep + char.toLocaleUpperCase(state.locale))
    case "trim":
      return text.trim()
    case "first":
      return text.trim().split(/\s+/)[0] ?? ""
    case "last": {
      const words = text.trim().split(/\s+/)
      return words[words.length - 1] ?? ""
    }
    case "truncate": {
      const length = Number(args[0] ?? 50)
      return text.length > length ? `${text.slice(0, length).trimEnd()}…` : text
    }
    case "replace":
      return text.split(String(args[0] ?? "")).join(String(args[1] ?? ""))
    case "number": {
      const number = asNumber(value)
      if (number === null) return text
      const decimals = args[0] === undefined ? undefined : Number(args[0])
      return new Intl.NumberFormat(state.locale, {
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals ?? 20,
      }).format(number)
    }
    case "currency": {
      const number = asNumber(value)
      if (number === null) return text
      return new Intl.NumberFormat(state.locale, {
        style: "currency",
        currency: String(args[0] ?? (state.locale.startsWith("en-US") ? "USD" : "EUR")),
      }).format(number)
    }
    case "date": {
      const date = parseDate(value)
      if (!date) return text
      return formatDate(date, String(args[0] ?? "DD.MM.YYYY"), state.locale)
    }
    case "add": {
      const date = parseDate(value)
      if (date) return formatDate(shiftDate(date, String(args[0] ?? "")), String(args[1] ?? "DD.MM.YYYY"), state.locale)
      const number = asNumber(value)
      return number === null ? text : number + Number(args[0] ?? 0)
    }
    default:
      state.errors.push(`Unknown filter "${name}"`)
      return value
  }
}
