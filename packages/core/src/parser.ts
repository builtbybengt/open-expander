/**
 * Parser for the Open Expander template language.
 *
 *   {{to.firstName or "zusammen"}}        output with fallback
 *   {{subject | upper}}                    filters
 *   {{date "DD.MM.YYYY" add="+3d"}}        helpers
 *   {{#if form.urgent}}…{{else}}…{{/if}}   blocks
 *   {{input name="kunde" required}}        form fields
 *   \{{ literal braces \}}                 escaping
 *   {{! comment }}
 */

import { decodeEntities, stripTags, unwrapBlockTagParagraphs } from "./html"

/* ------------------------------------------------------------------ */
/*  AST                                                                */
/* ------------------------------------------------------------------ */

export type Expr =
  | { type: "literal"; value: string | number | boolean | null }
  | { type: "path"; path: string[] }
  | { type: "not"; expr: Expr }
  | { type: "binary"; op: BinaryOp; left: Expr; right: Expr }

export type BinaryOp =
  | "or"
  | "and"
  | "=="
  | "!="
  | ">"
  | "<"
  | ">="
  | "<="
  | "contains"
  | "startsWith"
  | "endsWith"

export interface Filter {
  name: string
  args: Expr[]
}

export interface Args {
  positional: Expr[]
  named: Record<string, Expr>
}

export type Node =
  | { type: "text"; value: string }
  | { type: "output"; expr: Expr; filters: Filter[] }
  | { type: "helper"; name: string; args: Args; filters: Filter[] }
  | {
      type: "if"
      branches: { condition: Expr; body: Node[] }[]
      otherwise: Node[]
    }
  | { type: "block"; name: string; args: Args; body: Node[] }
  | { type: "error"; message: string; source: string }

export const HELPERS = new Set([
  "date",
  "time",
  "input",
  "textarea",
  "select",
  "option",
  "checkbox",
  "tab",
  "account",
])

export const BLOCKS = new Set(["if", "unless", "checkbox", "hidden", "select"])

const FLAGS = new Set(["required", "checked", "selected", "multiline"])

/* ------------------------------------------------------------------ */
/*  Tag scanning                                                       */
/* ------------------------------------------------------------------ */

type RawToken =
  | { kind: "text"; value: string }
  | { kind: "tag"; inner: string; source: string }

function scan(source: string, mode: "html" | "text"): RawToken[] {
  const tokens: RawToken[] = []
  let buffer = ""
  let i = 0

  const flush = () => {
    if (buffer) tokens.push({ kind: "text", value: buffer })
    buffer = ""
  }

  while (i < source.length) {
    // Escaped braces: \{{ and \}}
    if (source[i] === "\\" && source.startsWith("{{", i + 1)) {
      buffer += "{{"
      i += 3
      continue
    }
    if (source[i] === "\\" && source.startsWith("}}", i + 1)) {
      buffer += "}}"
      i += 3
      continue
    }

    if (source.startsWith("{{", i)) {
      const end = findTagEnd(source, i + 2)
      if (end === -1) {
        buffer += source.slice(i)
        break
      }
      flush()
      let inner = source.slice(i + 2, end)
      if (mode === "html") inner = decodeEntities(stripTags(inner))
      tokens.push({
        kind: "tag",
        inner: inner.trim(),
        source: source.slice(i, end + 2),
      })
      i = end + 2
      continue
    }

    buffer += source[i]
    i++
  }
  flush()
  return tokens
}

/** Find the closing `}}`, skipping over quoted strings. */
function findTagEnd(source: string, from: number): number {
  let quote: string | null = null
  for (let i = from; i < source.length; i++) {
    const char = source[i]
    if (quote) {
      if (char === "\\") {
        i++
        continue
      }
      if (char === quote) quote = null
      continue
    }
    if (char === '"' || char === "'" || char === "„" || char === "“") {
      quote = char === "„" ? "“" : char === "“" ? "”" : char
      continue
    }
    if (source.startsWith("}}", i)) return i
    if (source.startsWith("{{", i)) return -1
  }
  return -1
}

/* ------------------------------------------------------------------ */
/*  Tag tokenizer                                                      */
/* ------------------------------------------------------------------ */

type Token =
  | { kind: "string"; value: string }
  | { kind: "number"; value: number }
  | { kind: "ident"; value: string }
  | { kind: "op"; value: string }

const OPERATORS = ["==", "!=", ">=", "<=", "&&", "||", ">", "<", "=", "|", "(", ")", "!", ",", ":"]

function tokenize(input: string): Token[] {
  const tokens: Token[] = []
  let i = 0
  while (i < input.length) {
    const char = input[i]!
    if (/\s/.test(char)) {
      i++
      continue
    }
    if (char === '"' || char === "'" || char === "„" || char === "“") {
      const close = char === "„" ? "“" : char === "“" ? "”" : char
      let value = ""
      i++
      while (i < input.length && input[i] !== close) {
        if (input[i] === "\\" && i + 1 < input.length) {
          const next = input[i + 1]!
          value += next === "n" ? "\n" : next
          i += 2
          continue
        }
        value += input[i]
        i++
      }
      if (i >= input.length) throw new Error("Unclosed text (missing quote)")
      i++
      tokens.push({ kind: "string", value })
      continue
    }
    const number = /^-?\d+(?:\.\d+)?/.exec(input.slice(i))
    if (number && (char !== "-" || !/[\w)]/.test(input[i - 1] ?? ""))) {
      tokens.push({ kind: "number", value: Number(number[0]) })
      i += number[0].length
      continue
    }
    const ident = /^[\p{L}_@$][\p{L}\p{N}_.\-@$]*/u.exec(input.slice(i))
    if (ident) {
      tokens.push({ kind: "ident", value: ident[0].replace(/\.$/, "") })
      i += ident[0].length
      continue
    }
    const op = OPERATORS.find((candidate) => input.startsWith(candidate, i))
    if (op) {
      tokens.push({ kind: "op", value: op })
      i += op.length
      continue
    }
    throw new Error(`Unexpected character "${char}"`)
  }
  return tokens
}

/* ------------------------------------------------------------------ */
/*  Expression parser                                                  */
/* ------------------------------------------------------------------ */

const KEYWORD_LITERALS: Record<string, string | boolean | null> = {
  true: true,
  false: false,
  null: null,
  wahr: true,
  falsch: false,
}

class TokenStream {
  private index = 0
  constructor(private readonly tokens: Token[]) {}

  peek(offset = 0): Token | undefined {
    return this.tokens[this.index + offset]
  }

  next(): Token | undefined {
    return this.tokens[this.index++]
  }

  done(): boolean {
    return this.index >= this.tokens.length
  }

  isOp(value: string, offset = 0): boolean {
    const token = this.peek(offset)
    return token?.kind === "op" && token.value === value
  }

  isWord(value: string, offset = 0): boolean {
    const token = this.peek(offset)
    return token?.kind === "ident" && token.value === value
  }

  expectOp(value: string) {
    if (!this.isOp(value)) throw new Error(`Expected "${value}"`)
    this.index++
  }
}

function parseExpr(stream: TokenStream): Expr {
  return parseOr(stream)
}

function parseOr(stream: TokenStream): Expr {
  let left = parseAnd(stream)
  while (stream.isWord("or") || stream.isOp("||") || stream.isWord("oder")) {
    stream.next()
    left = { type: "binary", op: "or", left, right: parseAnd(stream) }
  }
  return left
}

function parseAnd(stream: TokenStream): Expr {
  let left = parseNot(stream)
  while (stream.isWord("and") || stream.isOp("&&") || stream.isWord("und")) {
    stream.next()
    left = { type: "binary", op: "and", left, right: parseNot(stream) }
  }
  return left
}

function parseNot(stream: TokenStream): Expr {
  if (stream.isWord("not") || stream.isOp("!") || stream.isWord("nicht")) {
    stream.next()
    return { type: "not", expr: parseNot(stream) }
  }
  return parseComparison(stream)
}

const COMPARISON_WORDS: Record<string, BinaryOp> = {
  contains: "contains",
  enthält: "contains",
  startsWith: "startsWith",
  endsWith: "endsWith",
  is: "==",
  ist: "==",
}

function parseComparison(stream: TokenStream): Expr {
  const left = parsePrimary(stream)
  const token = stream.peek()
  if (!token) return left
  let op: BinaryOp | undefined
  if (token.kind === "op" && ["==", "!=", ">", "<", ">=", "<="].includes(token.value)) {
    op = token.value as BinaryOp
  } else if (token.kind === "op" && token.value === "=") {
    op = "=="
  } else if (token.kind === "ident" && COMPARISON_WORDS[token.value]) {
    op = COMPARISON_WORDS[token.value]
    if (op === "==" && stream.isWord("not", 1)) {
      stream.next()
      op = "!="
    }
  }
  if (!op) return left
  stream.next()
  return { type: "binary", op, left, right: parsePrimary(stream) }
}

function parsePrimary(stream: TokenStream): Expr {
  const token = stream.next()
  if (!token) throw new Error("Expected an expression")
  if (token.kind === "string" || token.kind === "number") {
    return { type: "literal", value: token.value }
  }
  if (token.kind === "op" && token.value === "(") {
    const expr = parseExpr(stream)
    stream.expectOp(")")
    return expr
  }
  if (token.kind === "ident") {
    if (token.value in KEYWORD_LITERALS) {
      return { type: "literal", value: KEYWORD_LITERALS[token.value]! }
    }
    return { type: "path", path: token.value.split(".").filter(Boolean) }
  }
  throw new Error(`Unexpected "${token.value}"`)
}

function parseFilters(stream: TokenStream): Filter[] {
  const filters: Filter[] = []
  while (stream.isOp("|")) {
    stream.next()
    const name = stream.next()
    if (name?.kind !== "ident") throw new Error('Expected a filter name after "|"')
    const args: Expr[] = []
    while (!stream.done() && !stream.isOp("|")) {
      if (stream.isOp(",")) {
        stream.next()
        continue
      }
      if (stream.isOp(":")) {
        stream.next()
        continue
      }
      args.push(parsePrimary(stream))
    }
    filters.push({ name: name.value.replace(/:$/, ""), args })
  }
  return filters
}

function parseArgs(stream: TokenStream): Args {
  const args: Args = { positional: [], named: {} }
  while (!stream.done() && !stream.isOp("|")) {
    const token = stream.peek()!
    if (token.kind === "op" && token.value === ",") {
      stream.next()
      continue
    }
    if (token.kind === "ident" && stream.isOp("=", 1)) {
      stream.next()
      stream.next()
      args.named[token.value] = parsePrimary(stream)
      continue
    }
    if (token.kind === "ident" && FLAGS.has(token.value)) {
      stream.next()
      args.named[token.value] = { type: "literal", value: true }
      continue
    }
    args.positional.push(parsePrimary(stream))
  }
  return args
}

/* ------------------------------------------------------------------ */
/*  Template parser                                                    */
/* ------------------------------------------------------------------ */

type ParsedTag =
  | { kind: "comment" }
  | { kind: "open"; name: string; condition?: Expr; args: Args }
  | { kind: "close"; name: string }
  | { kind: "else"; condition?: Expr }
  | { kind: "node"; node: Node }

function parseTag(inner: string): ParsedTag {
  if (inner.startsWith("!")) return { kind: "comment" }

  if (inner.startsWith("/")) {
    return { kind: "close", name: inner.slice(1).trim() }
  }

  if (inner.startsWith("#")) {
    const stream = new TokenStream(tokenize(inner.slice(1)))
    const name = stream.next()
    if (name?.kind !== "ident") throw new Error("Expected a block name")
    if (!BLOCKS.has(name.value)) {
      throw new Error(`Unknown block "#${name.value}"`)
    }
    if (name.value === "if" || name.value === "unless") {
      const condition = parseExpr(stream)
      if (!stream.done()) throw new Error("Unexpected text after the condition")
      return { kind: "open", name: name.value, condition, args: { positional: [], named: {} } }
    }
    return { kind: "open", name: name.value, args: parseArgs(stream) }
  }

  const stream = new TokenStream(tokenize(inner))

  if (stream.isWord("else") || stream.isWord("sonst")) {
    stream.next()
    if (stream.isWord("if") || stream.isWord("wenn")) {
      stream.next()
      return { kind: "else", condition: parseExpr(stream) }
    }
    return { kind: "else" }
  }

  const first = stream.peek()
  const second = stream.peek(1)
  const isHelper =
    first?.kind === "ident" &&
    HELPERS.has(first.value) &&
    !(second?.kind === "op" && ["==", "!=", ">", "<", ">=", "<=", "&&", "||"].includes(second.value)) &&
    !(second?.kind === "ident" && ["or", "and", "oder", "und", "contains"].includes(second.value))

  if (isHelper) {
    stream.next()
    const args = parseArgs(stream)
    const filters = parseFilters(stream)
    return { kind: "node", node: { type: "helper", name: first.value, args, filters } }
  }

  const expr = parseExpr(stream)
  const filters = parseFilters(stream)
  if (!stream.done()) throw new Error("Unexpected text in the placeholder")
  return { kind: "node", node: { type: "output", expr, filters } }
}

interface Frame {
  name: string
  open: Extract<ParsedTag, { kind: "open" }>
  branches: { condition: Expr; body: Node[] }[]
  otherwise: Node[] | null
  current: Node[]
  source: string
}

export function parseTemplate(source: string, mode: "html" | "text" = "html"): Node[] {
  const prepared = mode === "html" ? unwrapBlockTagParagraphs(source) : source
  const root: Node[] = []
  const stack: Frame[] = []
  const target = () => (stack.length ? stack[stack.length - 1]!.current : root)

  for (const token of scan(prepared, mode)) {
    if (token.kind === "text") {
      target().push({ type: "text", value: token.value })
      continue
    }

    let tag: ParsedTag
    try {
      tag = parseTag(token.inner)
    } catch (error) {
      target().push({
        type: "error",
        message: error instanceof Error ? error.message : String(error),
        source: token.source,
      })
      continue
    }

    switch (tag.kind) {
      case "comment":
        break
      case "node":
        target().push(tag.node)
        break
      case "open": {
        const body: Node[] = []
        stack.push({
          name: tag.name,
          open: tag,
          branches: tag.condition ? [{ condition: tag.condition, body }] : [],
          otherwise: null,
          current: body,
          source: token.source,
        })
        break
      }
      case "else": {
        const frame = stack[stack.length - 1]
        if (!frame || (frame.name !== "if" && frame.name !== "unless")) {
          target().push({ type: "error", message: '"else" without "#if"', source: token.source })
          break
        }
        if (frame.otherwise) {
          target().push({ type: "error", message: 'Duplicate "else"', source: token.source })
          break
        }
        if (tag.condition) {
          const body: Node[] = []
          frame.branches.push({ condition: tag.condition, body })
          frame.current = body
        } else {
          frame.otherwise = []
          frame.current = frame.otherwise
        }
        break
      }
      case "close": {
        const frame = stack[stack.length - 1]
        if (!frame || frame.name !== tag.name) {
          target().push({
            type: "error",
            message: frame
              ? `"{{/${tag.name}}}" does not close "{{#${frame.name}}}"`
              : `"{{/${tag.name}}}" has no matching opening tag`,
            source: token.source,
          })
          break
        }
        stack.pop()
        target().push(frameToNode(frame))
        break
      }
    }
  }

  // Auto-close unterminated blocks so the user still sees output.
  while (stack.length) {
    const frame = stack.pop()!
    const parent = stack.length ? stack[stack.length - 1]!.current : root
    parent.push({
      type: "error",
      message: `"{{#${frame.name}}}" is never closed with "{{/${frame.name}}}"`,
      source: frame.source,
    })
    parent.push(frameToNode(frame))
  }

  return root
}

function frameToNode(frame: Frame): Node {
  if (frame.name === "if" || frame.name === "unless") {
    const branches =
      frame.name === "unless"
        ? frame.branches.map((branch, index) =>
            index === 0
              ? { condition: { type: "not" as const, expr: branch.condition }, body: branch.body }
              : branch
          )
        : frame.branches
    return { type: "if", branches, otherwise: frame.otherwise ?? [] }
  }
  return {
    type: "block",
    name: frame.name,
    args: frame.open.args,
    body: frame.branches[0]?.body ?? frame.current,
  }
}
