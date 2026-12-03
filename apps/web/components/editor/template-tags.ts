import { Extension } from "@tiptap/react"
import { Plugin, PluginKey } from "@tiptap/pm/state"
import { Decoration, DecorationSet } from "@tiptap/pm/view"
import type { Node as PMNode } from "@tiptap/pm/model"

const TAG = /(?<!\\)\{\{(?:[^}]|\}(?!\}))*\}\}/g

function decorate(doc: PMNode) {
  const decorations: Decoration[] = []
  doc.descendants((node, pos) => {
    if (!node.isText || !node.text) return
    for (const match of node.text.matchAll(TAG)) {
      const start = pos + (match.index ?? 0)
      const source = match[0]
      const kind = /^\{\{\s*[#/]|^\{\{\s*else\b/.test(source)
        ? "block"
        : /^\{\{\s*(input|textarea|select|checkbox|option)\b/.test(source)
          ? "field"
          : "value"
      decorations.push(
        Decoration.inline(start, start + source.length, {
          class: `oe-tag oe-tag-${kind}`,
          spellcheck: "false",
        })
      )
    }
  })
  return DecorationSet.create(doc, decorations)
}

/** Highlights {{template tags}} in the editor so they read as code. */
export const TemplateTagHighlight = Extension.create({
  name: "templateTagHighlight",
  addProseMirrorPlugins() {
    const key = new PluginKey("templateTagHighlight")
    return [
      new Plugin({
        key,
        state: {
          init: (_, { doc }) => decorate(doc),
          apply: (tr, old) => (tr.docChanged ? decorate(tr.doc) : old),
        },
        props: {
          decorations(state) {
            return key.getState(state)
          },
        },
      }),
    ]
  },
})
