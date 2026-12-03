<p align="center">
  <img src="assets/marketing/hero.png" alt="Open Expander: type less, say more. The free, open-source text expander for Gmail, LinkedIn, Outlook and every text field in your browser." width="100%">
</p>

<p align="center">
  <strong>The free and open-source text expander for Gmail, LinkedIn, Outlook, Facebook and every other text field in your browser.</strong><br>
  No subscription. No snippet limits. No "upgrade to unlock".
</p>

<p align="center">
  <img alt="License: MIT" src="https://img.shields.io/badge/license-MIT-1468FF">
  <img alt="Price: free" src="https://img.shields.io/badge/price-%240%20forever-16A34A">
  <img alt="Browsers" src="https://img.shields.io/badge/browsers-Chrome%20%C2%B7%20Edge%20%C2%B7%20Firefox%20%C2%B7%20Safari%20%C2%B7%20Opera-0B1220">
  <img alt="TypeScript" src="https://img.shields.io/badge/built%20with-TypeScript-3178C6">
</p>

---

You write the same emails, LinkedIn messages and support replies every day. Open Expander turns them into snippets you insert with a short shortcut, and fills in the recipient's name, today's date and anything else that changes.

Paid text expanders charge per seat and put variables, forms and team sharing behind higher tiers. Open Expander includes all of them, the code is MIT-licensed, and you can host it yourself.

## How it works

<img src="assets/marketing/how-it-works.png" alt="1. Save a snippet with variables. 2. Type its shortcut and press Tab. 3. The personalized text is inserted." width="100%">

1. **Save a snippet** in the web app, with variables like `{{to.firstName}}`, dates, form fields and conditions.
2. **Type its shortcut** in any text field and press <kbd>Tab</kbd>. Or press <kbd>Ctrl</kbd>+<kbd>Space</kbd> to search all snippets.
3. **Done.** The recipient, dates and your form answers are already filled in.

## Works everywhere

<img src="assets/marketing/works-everywhere.png" alt="Works in every text field: Gmail, LinkedIn, Outlook, Facebook and any website." width="100%">

| Site | What the integration knows |
| --- | --- |
| **Gmail** | Recipients (To/CC/BCC), subject, your account, sender aliases, plus a snippet sidebar |
| **LinkedIn** | The person you're messaging, in messages and comments |
| **Outlook.com** | Recipients and subject |
| **Facebook & Messenger** | Posts, comments and chats |
| **Any other site** | Every input, textarea and rich-text editor. Pull data from other open tabs (your CRM, help desk…) with `{{tab}}` |

Ways to insert a snippet: shortcut + <kbd>Tab</kbd>, the search dialog (<kbd>Ctrl</kbd>+<kbd>Space</kbd>), the bubble inside the focused field, or the right-click menu.

## Free forever

<img src="assets/marketing/free-forever.png" alt="Free. Forever. No catch. Unlimited snippets, team sharing, variables and forms, open source (MIT)." width="100%">

## Features

- **Dynamic snippets.** Variables for recipient, sender, subject and account, date math (`+2bd` = two business days from now), fallbacks, filters and if/else conditions.
- **Fill-in forms.** Text fields, number fields, dates, dropdowns, multi-line fields and optional sections. A small form opens before the snippet is inserted.
- **Email actions.** A snippet can also set the subject, To/CC/BCC, the sender alias and attachments.
- **Team sharing.** Share snippets with your team through Clerk Organizations.
- **Organized.** Tags, search, a trash bin and automatic backups.
- **AI-ready.** A built-in [MCP server](#mcp-server) lets Claude and other assistants search, fill in and edit your snippets.
- **Preview = result.** The web app preview and the extension run the same template engine, so what you see is what gets inserted.

## Template language (quick reference)

The full reference is in the web app under **Template language** (`/dashboard/help`).

| Purpose | Example |
| --- | --- |
| Recipient / sender | `{{to.firstName}}`, `{{to.email}}`, `{{from.name}}`, `{{cc.firstNames}}`, `{{bcc.email}}` |
| Subject, your account | `{{subject}}`, `{{account.firstName}}`, `{{account.email}}` |
| Fallback | `{{to.firstName \| default "there"}}` |
| Date / time | `{{date "MMMM D, YYYY"}}`, `{{date "dddd" add="+2bd"}}`, `{{time "HH:mm"}}` |
| Conditions | `{{#if to.email contains "@acme.com" and not cc.email}}…{{else}}…{{/if}}` |
| Other tabs | `{{tab url="*crm*" selector=".customer-name"}}` |
| Input fields | `{{input name="customer" label="Customer" required}}`, `{{input name="qty" type="number" min=1 max=10}}`, `{{input name="meeting" type="date" format="MMMM D"}}` |
| Multi-line / choice | `{{textarea name="note"}}`, `{{select name="plan" options="Basic, Pro"}}` |
| Optional content | `{{#checkbox name="discount" label="Discount"}}… 10% off …{{/checkbox}}` |
| Reuse a value | `{{form.customer \| upper}}` or just `{{customer}}` |
| Hidden fields | `{{#hidden}}{{input name="amount" type="number"}}{{/hidden}}{{amount \| currency}}` |
| Literal braces | `\{{` outputs a literal `{{` |

Form values also work in the subject, To, CC, BCC and sender alias (the **Actions** tab in the editor).

## Self-hosting

Open Expander is a monorepo with a browser extension, a web app and a Convex backend. Clerk handles sign-in and teams. Both Convex and Clerk have free tiers that cover personal and small-team use.

```
apps/
  web/         Next.js 16 – management app (Clerk, Convex, TipTap)
  extension/   WXT – browser extension (React in a Shadow DOM)
packages/
  core/        Template language (parser + renderer), variables, dates, shortcuts – with tests
  backend/     Convex: schema, queries/mutations, backups, crons, file storage
  ui/          Design system (OKLCH tokens, shadcn/base-ui, Hugeicons)
```

Requirements: Node ≥ 20, pnpm 11.

```bash
pnpm install
```

### 1. Clerk

1. Create an application at [clerk.com](https://clerk.com).
2. Create a **JWT template** named `convex` (use the "Convex" preset). Note the *Issuer* URL.
3. Enable **Organizations**. The active organization is the team snippets are shared with.
4. After the first extension build, add the extension origin under *Allowed origins*, e.g. `chrome-extension://<extension-id>` (see below).

### 2. Convex

```bash
pnpm convex:dev           # creates a deployment and writes packages/backend/.env.local
npx convex env set CLERK_JWT_ISSUER_DOMAIN https://<your-clerk>.clerk.accounts.dev   # run in packages/backend
```

### 3. Web app

```bash
cp apps/web/.env.example apps/web/.env.local   # add the Convex URL and Clerk keys
pnpm --filter @workspace/web dev               # http://localhost:3000
```

### 4. Extension

```bash
cp apps/extension/.env.example apps/extension/.env   # same values as the web app
pnpm --filter @workspace/extension dev               # launches Chrome with the extension loaded
```

The extension has no login form of its own. Clerk syncs the session from the web app (`WXT_PUBLIC_WEB_APP_URL` is the *sync host*): sign in to the web app and you're signed in to the extension.

**Stable extension ID (Chrome/Edge/Opera):** Clerk needs to know the extension origin. To keep the ID from changing between dev builds, generate a key and set it as `WXT_EXTENSION_KEY`:

```bash
openssl genrsa 2048 | openssl rsa -pubout -outform DER | openssl base64 -A
```

The resulting ID is shown at `chrome://extensions`. Add it to Clerk under *Allowed origins*.

### Builds

```bash
pnpm --filter @workspace/extension build:chrome    # .output/chrome-mv3
pnpm --filter @workspace/extension build:firefox   # .output/firefox-mv3
pnpm --filter @workspace/extension build:edge
pnpm --filter @workspace/extension build:opera
pnpm --filter @workspace/extension build:safari    # then:
xcrun safari-web-extension-converter apps/extension/.output/safari-mv3
pnpm --filter @workspace/extension zip:all         # store packages
```

Firefox treats `<all_urls>` as an optional permission in MV3. After installing, allow access to all websites under *Add-ons → Open Expander → Permissions*.

## MCP server

The web app serves an MCP server at `/api/mcp` (Streamable HTTP, stateless), so AI assistants like Claude can search, read, fill in and edit your snippets.

1. In the web app, go to **Settings → API keys & MCP** and create a key (`oe_…`). Only a SHA-256 hash is stored. If a team is active when you create the key, it can also see snippets shared with that team.
2. Connect a client, e.g. Claude Code:

```bash
claude mcp add --transport http open-expander http://localhost:3000/api/mcp \
  --header "Authorization: Bearer oe_…"
```

| Tool | Purpose |
| --- | --- |
| `search_templates` | Search by title, shortcut, tag or content |
| `get_template` | Read a snippet by ID or shortcut |
| `render_template` | Fill in a snippet with recipient, subject and form values (same engine as the extension) |
| `create_template` / `update_template` | Create and edit (tags by name; missing tags are created) |
| `delete_template` | Move to the trash |
| `list_tags`, `whoami`, `template_language_reference` | Tags, account, syntax reference |

Code: `apps/web/app/api/mcp/route.ts`, `apps/web/lib/mcp-server.ts`, `packages/backend/convex/mcp.ts`, `packages/backend/convex/apiKeys.ts`.

## Development

```bash
pnpm typecheck   # all packages
pnpm test        # template engine (vitest)
pnpm lint
pnpm build
```

## Known limitations

- **Site integrations** for Gmail, Outlook.com, LinkedIn and Facebook rely on DOM heuristics (`apps/extension/lib/adapters`). These sites change their markup often, so the selectors need checking against the live sites. Pull requests welcome.
- **Sender aliases** can only be switched in Gmail. Outlook shows a notice instead.
- **Attachments** are added through the draft's file input or a simulated drag and drop. Whether a site accepts that depends on the site.
- The extension UI uses `rem` units, so sites with an unusual root font size can scale it.

## Contributing

Bug reports, site adapters, translations and pull requests are all welcome. If a site integration breaks, open an issue with the URL and what happened. That's often enough to fix the selector.

## Brand assets

Marketing graphics live in [`assets/marketing`](assets/marketing): README images, a GitHub social preview (`social-preview.png`, 1280×640) and Chrome Web Store promo tiles (`store-promo-small.png` 440×280, `store-promo-marquee.png` 1400×560). They're rendered from HTML in `assets/marketing/src`. Edit the HTML and run `assets/marketing/render.sh` to regenerate them.

## License

[MIT](LICENSE). Free to use, modify and share, forever.
