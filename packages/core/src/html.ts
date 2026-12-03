const ENTITY_MAP: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  "#39": "'",
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
}

export function decodeEntities(value: string): string {
  return value.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (match, entity: string) => {
    const lower = entity.toLowerCase()
    if (ENTITY_MAP[lower] !== undefined) return ENTITY_MAP[lower]!
    if (lower.startsWith("#x")) {
      return String.fromCodePoint(parseInt(lower.slice(2), 16))
    }
    if (lower.startsWith("#")) {
      return String.fromCodePoint(parseInt(lower.slice(1), 10))
    }
    return match
  })
}

/** Strip HTML tags (used for template tags that a rich-text editor split). */
export function stripTags(value: string): string {
  return value.replace(/<[^>]*>/g, "")
}

const BLOCK_TAGS =
  /<\/?(p|div|h[1-6]|li|ul|ol|table|tr|blockquote|pre|section|article)\b[^>]*>/gi

/** Convert rich-text HTML to readable plain text. */
export function htmlToText(html: string): string {
  let text = html
    .replace(/\r\n?/g, "\n")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(td|th)>/gi, "\t")
    .replace(/<\/li>/gi, "")
    .replace(/<li\b[^>]*>/gi, "\n• ")
    .replace(/<\/p>\s*<p\b[^>]*>/gi, "\n")
    .replace(BLOCK_TAGS, "\n")
    .replace(/<img\b[^>]*alt="([^"]*)"[^>]*>/gi, "$1")
    .replace(/<[^>]+>/g, "")
  text = decodeEntities(text)
  return text
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/^\n+|\n+$/g, "")
}

/** Turn plain text (from a textarea field) into safe HTML. */
export function textToHtml(text: string): string {
  return escapeHtml(text).replace(/\n/g, "<br>")
}

/**
 * Rich-text editors wrap every line in a paragraph. A block tag on its own
 * line (`<p>{{#if x}}</p>`) would otherwise leave an empty paragraph behind,
 * so unwrap paragraphs that contain nothing but block tags.
 */
export function unwrapBlockTagParagraphs(html: string): string {
  return html.replace(
    /<p\b[^>]*>((?:\s|&nbsp;|<br\s*\/?>)*(?:\{\{\s*(?:[#/!]|else\b)(?:[^}]|\}(?!\}))*\}\}(?:\s|&nbsp;|<br\s*\/?>)*)+)<\/p>/gi,
    (_match, inner: string) =>
      inner.replace(/&nbsp;|<br\s*\/?>/gi, "").trim()
  )
}
