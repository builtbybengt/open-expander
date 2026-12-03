import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js"
import { ConvexHttpClient } from "convex/browser"
import { z } from "zod"

import { api } from "@workspace/backend/convex/_generated/api"
import {
  CATALOG,
  FILTERS,
  analyzeTemplate,
  normalizePerson,
  planInsertion,
  splitAddresses,
  type Person,
  type RenderContext,
} from "@workspace/core"

const SERVER_INFO = { name: "open-expander", version: "0.1.0" }

const INSTRUCTIONS = `Open Expander stores the user's text templates ("snippets") with shortcuts, tags and a template language.
- Find templates with search_templates, read one with get_template (by id or shortcut).
- Fill in a template for the user with render_template: pass recipient/sender/subject and form values.
- Template bodies are HTML. Use {{…}} tags for variables, conditions and form fields; call template_language_reference before writing templates that use them.
- Deleting moves a template to the trash (restorable for 30 days in the web app).`

const personSchema = z
  .union([
    z.string().describe('A name and/or email, e.g. "Anna Schmidt <anna@example.com>"'),
    z.object({
      name: z.string().optional(),
      firstName: z.string().optional(),
      lastName: z.string().optional(),
      email: z.string().optional(),
    }),
  ])
  .describe("A person")

type PersonInput = z.infer<typeof personSchema>

function toPerson(input: PersonInput): Person {
  if (typeof input !== "string") return input
  const match = input.match(/^\s*(.*?)\s*<([^>]+)>\s*$/)
  if (match) return { name: match[1], email: match[2] }
  return input.includes("@") ? { email: input.trim() } : { name: input.trim() }
}

function toPeople(input?: PersonInput | PersonInput[]): Person[] | undefined {
  if (input === undefined) return undefined
  const list = Array.isArray(input) ? input : [input]
  return list.flatMap((item) =>
    typeof item === "string" && /[,;]/.test(item) ? splitAddresses(item).map(toPerson) : [toPerson(item)]
  )
}

const templateFields = {
  title: z.string().optional().describe("Display name"),
  shortcut: z.string().optional().describe('Abbreviation typed before Tab to expand, e.g. "/thx". Must be unique.'),
  body: z
    .string()
    .optional()
    .describe("Template body as HTML (e.g. <p>Hi {{to.firstName}},</p>). Plain text is accepted too."),
  subject: z.string().optional().describe("Email subject to set when inserting (may contain template tags)"),
  to: z.string().optional().describe("Recipients to add when inserting, comma-separated"),
  cc: z.string().optional().describe("CC recipients to add, comma-separated"),
  bcc: z.string().optional().describe("BCC recipients to add, comma-separated"),
  fromAlias: z.string().optional().describe("Sender alias to switch to (Gmail)"),
  tags: z.array(z.string()).optional().describe("Tag names. Missing tags are created."),
}

/** Wrap plain text in paragraphs so it renders like editor content. */
function toHtml(body: string | undefined) {
  if (body === undefined) return undefined
  if (/<\/?[a-z][\s\S]*>/i.test(body)) return body
  const escape = (text: string) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
  return body
    .split(/\n{2,}/)
    .map((paragraph) => `<p>${escape(paragraph).replace(/\n/g, "<br>")}</p>`)
    .join("")
}

function json(value: unknown) {
  return { content: [{ type: "text" as const, text: JSON.stringify(value, null, 2) }] }
}

function failure(error: unknown) {
  const data = (error as { data?: unknown })?.data
  const message =
    typeof data === "string" ? data : error instanceof Error ? error.message.replace(/^.*Uncaught ConvexError: /s, "") : String(error)
  return { content: [{ type: "text" as const, text: message.split("\n")[0] ?? message }], isError: true }
}

function referenceText() {
  const lines = ["# Open Expander template language", "", "Tags use double curly braces. Write \\{{ for a literal {{.", ""]
  for (const group of CATALOG) {
    lines.push(`## ${group.label}`)
    for (const item of group.items) {
      lines.push(`- ${item.label}: \`${item.snippet}\`${item.description ? ` (${item.description})` : ""}`)
    }
    lines.push("")
  }
  lines.push("## Filters (append to a value)")
  for (const filter of FILTERS) lines.push(`- \`${filter.snippet}\`: ${filter.description ?? filter.label}`)
  lines.push(
    "",
    "## Conditions",
    "Operators: and, or, not, ==, !=, >, <, >=, <=, contains, startsWith, endsWith. Blocks: {{#if}}…{{else if …}}…{{else}}…{{/if}}, {{#unless}}…{{/unless}}.",
    "",
    "## Dates",
    'Tokens: YYYY YY MMMM MMM MM M DD D dddd ddd HH H hh h mm ss A W (ISO week). Literal text in [brackets]. Shift with add="+7d" (y, M, w, d, bd = business days, h, m).',
    "",
    "## Forms",
    "Any input/textarea/select/checkbox makes the extension show a form before inserting. Reuse a value with {{form.name}} or {{name}}; form values also work in subject, to, cc, bcc and fromAlias."
  )
  return lines.join("\n")
}

export function createMcpServer(apiKey: string) {
  const convex = new ConvexHttpClient(process.env.NEXT_PUBLIC_CONVEX_URL!)
  const server = new McpServer(SERVER_INFO, { instructions: INSTRUCTIONS })

  server.registerTool(
    "whoami",
    {
      title: "Current account",
      description: "Show which Open Expander account this API key belongs to.",
      annotations: { readOnlyHint: true },
    },
    async () => {
      try {
        return json(await convex.query(api.mcp.whoami, { apiKey }))
      } catch (error) {
        return failure(error)
      }
    }
  )

  server.registerTool(
    "search_templates",
    {
      title: "Search templates",
      description:
        "Search the user's templates (own and shared with them) by title, shortcut, tag or content. Without a query, returns the most recently updated templates.",
      inputSchema: {
        query: z.string().optional().describe("Search text"),
        tag: z.string().optional().describe("Only templates with this tag name"),
        limit: z.number().int().min(1).max(100).optional().describe("Max results (default 25)"),
      },
      annotations: { readOnlyHint: true },
    },
    async ({ query, tag, limit }) => {
      try {
        return json(await convex.query(api.mcp.searchTemplatesByKey, { apiKey, query, tag, limit }))
      } catch (error) {
        return failure(error)
      }
    }
  )

  server.registerTool(
    "get_template",
    {
      title: "Get template",
      description: "Get a template's full content (HTML body, actions, tags) by id or shortcut.",
      inputSchema: { template: z.string().describe("Template id or shortcut") },
      annotations: { readOnlyHint: true },
    },
    async ({ template }) => {
      try {
        return json(await convex.query(api.mcp.getTemplateByKey, { apiKey, ref: template }))
      } catch (error) {
        return failure(error)
      }
    }
  )

  server.registerTool(
    "render_template",
    {
      title: "Render template",
      description:
        "Fill in a template the same way the browser extension does and return the final text and HTML, plus subject/recipients it would set. Lists form fields that still need values.",
      inputSchema: {
        template: z.string().describe("Template id or shortcut"),
        to: z.union([personSchema, z.array(personSchema)]).optional().describe("Recipient(s)"),
        cc: z.union([personSchema, z.array(personSchema)]).optional(),
        bcc: z.union([personSchema, z.array(personSchema)]).optional(),
        from: personSchema.optional().describe("Sender (defaults to the account)"),
        subject: z.string().optional().describe("Current email subject"),
        form: z
          .record(z.union([z.string(), z.number(), z.boolean()]))
          .optional()
          .describe("Values for the template's form fields, keyed by field name"),
        locale: z.string().optional().describe('Locale for dates and numbers, e.g. "en-US" (default) or "de-DE"'),
      },
      annotations: { readOnlyHint: true },
    },
    async ({ template: ref, to, cc, bcc, from, subject, form, locale }) => {
      try {
        const [found, account] = await Promise.all([
          convex.query(api.mcp.getTemplateByKey, { apiKey, ref }),
          convex.query(api.mcp.whoami, { apiKey }),
        ])
        // Attachment URLs are not needed to render; only names are reported.
        const template = { ...found, attachments: found.attachments.map((file) => ({ ...file, url: "" })) }
        const accountPerson = normalizePerson({ name: account.name, email: account.email })
        const ctx: RenderContext = {
          page: {
            to: toPeople(to),
            cc: toPeople(cc),
            bcc: toPeople(bcc),
            from: from ? toPerson(from) : accountPerson,
            subject,
          },
          account: accountPerson,
          form,
          locale,
        }
        const analysis = analyzeTemplate(template, ctx)
        const plan = planInsertion(template, ctx)
        const missing = analysis.fields
          .filter((field) => field.required && field.type !== "checkbox")
          .filter((field) => String(form?.[field.name] ?? "").trim() === "")
          .map((field) => field.name)
        return json({
          title: template.title,
          text: plan.text,
          html: plan.html,
          actions: {
            subject: plan.subject ?? null,
            to: plan.to,
            cc: plan.cc,
            bcc: plan.bcc,
            fromAlias: plan.fromAlias ?? null,
            attachments: plan.attachments.map((attachment) => attachment.name),
          },
          fields: analysis.fields.map(({ name, type, label, required, options, defaultValue }) => ({
            name,
            type,
            label,
            required: Boolean(required),
            options: options?.map((option) => option.value),
            defaultValue,
          })),
          missingRequiredFields: missing,
          tabReads: analysis.tabQueries.length
            ? "This template reads data from other browser tabs; those values are empty here."
            : undefined,
          errors: plan.errors,
        })
      } catch (error) {
        return failure(error)
      }
    }
  )

  server.registerTool(
    "create_template",
    {
      title: "Create template",
      description: "Create a new template owned by the user.",
      inputSchema: { ...templateFields, title: z.string().describe("Display name"), body: templateFields.body.unwrap() },
    },
    async ({ body, ...fields }) => {
      try {
        return json(await convex.mutation(api.mcp.createTemplateByKey, { apiKey, ...fields, body: toHtml(body) }))
      } catch (error) {
        return failure(error)
      }
    }
  )

  server.registerTool(
    "update_template",
    {
      title: "Update template",
      description:
        "Change a template. Only the fields you pass are updated; `tags` replaces the whole tag list. Needs edit access.",
      inputSchema: { template: z.string().describe("Template id or shortcut"), ...templateFields },
      annotations: { idempotentHint: true },
    },
    async ({ template, body, ...fields }) => {
      try {
        return json(
          await convex.mutation(api.mcp.updateTemplateByKey, { apiKey, ref: template, ...fields, body: toHtml(body) })
        )
      } catch (error) {
        return failure(error)
      }
    }
  )

  server.registerTool(
    "delete_template",
    {
      title: "Move template to trash",
      description: "Move a template the user owns to the trash. It can be restored in the web app for 30 days.",
      inputSchema: { template: z.string().describe("Template id or shortcut") },
      annotations: { destructiveHint: true },
    },
    async ({ template }) => {
      try {
        return json(await convex.mutation(api.mcp.trashTemplateByKey, { apiKey, ref: template }))
      } catch (error) {
        return failure(error)
      }
    }
  )

  server.registerTool(
    "list_tags",
    {
      title: "List tags",
      description: "List the user's tags with how many templates use each.",
      annotations: { readOnlyHint: true },
    },
    async () => {
      try {
        return json(await convex.query(api.mcp.listTagsByKey, { apiKey }))
      } catch (error) {
        return failure(error)
      }
    }
  )

  server.registerTool(
    "template_language_reference",
    {
      title: "Template language reference",
      description: "Syntax for variables, dates, conditions, filters and form fields in template bodies.",
      annotations: { readOnlyHint: true },
    },
    async () => ({ content: [{ type: "text" as const, text: referenceText() }] })
  )

  server.registerResource(
    "template-language",
    "open-expander://reference/template-language",
    { title: "Template language reference", mimeType: "text/markdown" },
    async (uri) => ({ contents: [{ uri: uri.href, mimeType: "text/markdown", text: referenceText() }] })
  )

  return server
}
