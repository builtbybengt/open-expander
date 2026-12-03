/**
 * Catalog of insertable snippets for the editor's "Insert" menu, the in-app
 * reference and the MCP reference.
 */

export interface CatalogItem {
  label: string
  snippet: string
  description?: string
}

export interface CatalogGroup {
  id: string
  label: string
  items: CatalogItem[]
}

const personItems = (prefix: string, who: string): CatalogItem[] => [
  { label: `${who}: first name`, snippet: `{{${prefix}.firstName}}` },
  { label: `${who}: last name`, snippet: `{{${prefix}.lastName}}` },
  { label: `${who}: full name`, snippet: `{{${prefix}.name}}` },
  { label: `${who}: email`, snippet: `{{${prefix}.email}}` },
]

export const CATALOG: CatalogGroup[] = [
  {
    id: "recipient",
    label: "Recipient",
    items: [
      ...personItems("to", "Recipient"),
      {
        label: "All first names",
        snippet: "{{to.firstNames}}",
        description: '"Anna, Ben and Carla"',
      },
      {
        label: "First name with fallback",
        snippet: '{{to.firstName or "there"}}',
        description: "Used when the variable is empty",
      },
    ],
  },
  { id: "sender", label: "Sender", items: personItems("from", "Sender") },
  {
    id: "copies",
    label: "CC / BCC",
    items: [...personItems("cc", "CC"), ...personItems("bcc", "BCC")],
  },
  {
    id: "context",
    label: "Context",
    items: [
      { label: "Current subject", snippet: "{{subject}}" },
      { label: "My name", snippet: "{{account.name}}" },
      { label: "My first name", snippet: "{{account.firstName}}" },
      { label: "My email", snippet: "{{account.email}}" },
      { label: "Page title", snippet: "{{site.title}}" },
      { label: "Page URL", snippet: "{{site.url}}" },
    ],
  },
  {
    id: "helpers",
    label: "Dates & logic",
    items: [
      { label: "Today's date", snippet: '{{date "MMMM D, YYYY"}}' },
      { label: "Time", snippet: '{{time "HH:mm"}}' },
      { label: "Date in 7 days", snippet: '{{date "dddd, MMMM D" add="+7d"}}' },
      { label: "In 3 business days", snippet: '{{date "YYYY-MM-DD" add="+3bd"}}' },
      {
        label: "If / else",
        snippet: "{{#if to.firstName}}Hi {{to.firstName}},{{else}}Hello,{{/if}}",
      },
      {
        label: "And / or",
        snippet: '{{#if form.urgent and to.email contains "@company.com"}}…{{/if}}',
      },
      {
        label: "Value from another tab",
        snippet: '{{tab url="*crm.example.com*" selector=".customer-name"}}',
        description: "Reads text from another open tab",
      },
    ],
  },
  {
    id: "forms",
    label: "Form",
    items: [
      { label: "Text field", snippet: '{{input name="customer" label="Customer" placeholder="Acme Inc." required}}' },
      { label: "Number field", snippet: '{{input name="quantity" type="number" label="Quantity" min=1 max=100 step=1 value=1}}' },
      { label: "Date picker", snippet: '{{input name="meeting" type="date" label="Meeting" format="MMMM D, YYYY"}}' },
      { label: "Multi-line field", snippet: '{{textarea name="note" label="Note" rows=3}}' },
      { label: "Dropdown (short)", snippet: '{{select name="plan" label="Plan" options="Basic, Pro, Enterprise"}}' },
      {
        label: "Dropdown with options",
        snippet:
          '{{#select name="salutation" label="Salutation"}}{{option "Mr."}}{{option "Ms."}}{{option value="" label="None"}}{{/select}}',
      },
      {
        label: "Optional section",
        snippet: '{{#checkbox name="discount" label="Mention discount"}}You get a 10% discount.{{/checkbox}}',
      },
      { label: "Reuse a field", snippet: "{{form.customer}}" },
      {
        label: "Hidden block",
        snippet: '{{#hidden}}{{input name="amount" type="number" label="Amount"}}{{/hidden}}{{form.amount | currency "USD"}}',
        description: "Ask for a value, but only output it formatted later",
      },
    ],
  },
]

export const FILTERS: CatalogItem[] = [
  { label: "upper", snippet: "| upper", description: "UPPERCASE" },
  { label: "lower", snippet: "| lower", description: "lowercase" },
  { label: "capitalize", snippet: "| capitalize", description: "First letter uppercase" },
  { label: "title", snippet: "| title", description: "Every Word Capitalized" },
  { label: "default", snippet: '| default "…"', description: "Fallback value" },
  { label: "first / last", snippet: "| first", description: "First / last word" },
  { label: "truncate", snippet: "| truncate 40", description: "Shorten with …" },
  { label: "number", snippet: "| number 2", description: "Number with decimals" },
  { label: "currency", snippet: '| currency "USD"', description: "Currency" },
  { label: "date", snippet: '| date "YYYY-MM-DD"', description: "Format a date" },
  { label: "add", snippet: '| add "+14d"', description: "Shift a date" },
  { label: "replace", snippet: '| replace "a" "b"', description: "Replace text" },
]
