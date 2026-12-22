# Atlas extension SDK

Build, sign and run extensions for [Atlas CMDB](https://atlas-cmdb.com), a solution by
[ProjectSource V.o.F.](https://projectsource.nl)

| Package | What it is |
| --- | --- |
| [`@atlas-cmdb/extension-sdk`](https://www.npmjs.com/package/@atlas-cmdb/extension-sdk) | manifest schema, the `atlas-ext` CLI (build, sign, verify, dev) and the server runtime (`/server`) |
| [`@atlas-cmdb/ui`](https://www.npmjs.com/package/@atlas-cmdb/ui) | the Atlas theme for extension UIs and the types of the `atlas` context |

Official extensions live in [atlas-cmdb/extensions](https://github.com/atlas-cmdb/extensions).

## How an extension works

An extension is one signed package, `<id>-<version>.atlasx`:

```
atlas-extension.json   manifest: id, version, publisher, scopes, settings, functions, UI contributions
ui/index.mjs           custom elements, bundled with their own Svelte runtime
assets/…               icons, images
signature.json         ed25519 signature of the publisher over everything above
```

- **UI**: Atlas mounts your custom elements into slots — navigation entries, full pages,
  asset tabs, home-page widgets and the settings page — and gives each one an `atlas`
  context (organisation, user, `atlas.api.call(fn, input)`, navigation, toasts). Your
  elements get the Atlas theme in their shadow root, so plain HTML looks like Atlas.
  A page sits under a header Atlas draws: the manifest's `title` and `description`, which the
  page can change (`atlas.page.setTitle()`, `setDescription()`), and an element for its
  buttons (`atlas.page.actionsSlot()`). Full-screen pages (`layout: "fullscreen"`) draw
  everything themselves.
- **Server** (optional): an OCI image, pinned by digest in the manifest. Atlas runs it in
  a locked-down container and calls your `functions`. The container has no database and
  no network: it reads and writes Atlas data through the Atlas API with a short-lived
  token scoped to the organisation and the `scopes` an admin approved.

## Quick start

Node.js 20 or later.

```sh
npm i -D @atlas-cmdb/extension-sdk @atlas-cmdb/ui vite svelte @sveltejs/vite-plugin-svelte
npx atlas-ext keygen acme --out ~/.atlas-keys     # once per publisher; keep acme.key secret
```

`atlas-extension.json`:

```json
{
	"$schema": "./node_modules/@atlas-cmdb/extension-sdk/atlas-extension.schema.json",
	"id": "hello",
	"name": "Hello",
	"version": "1.0.0",
	"publisher": "acme",
	"atlasApi": "^1.0",
	"contributes": {
		"widgets": [{ "id": "card", "title": "Hello", "element": "hello-card", "sizes": ["1x1"] }]
	}
}
```

`ui/index.ts` imports your elements; every `.svelte` file compiles to a custom element:

```svelte
<!-- ui/Card.svelte -->
<svelte:options customElement="hello-card" />
<script lang="ts">
	import type { AtlasContext } from '@atlas-cmdb/ui';
	let { atlas }: { atlas: AtlasContext } = $props();
</script>

<div class="atlas-card">Hello {atlas.user.name}</div>
```

```sh
npx atlas-ext validate
npx atlas-ext build --key ~/.atlas-keys/acme.key          # → dist/hello-1.0.0.atlasx
npx atlas-ext verify dist/hello-1.0.0.atlasx --pub ~/.atlas-keys/acme.pub
```

## Server part

Declare `functions` (and `scopes`, `settings`, `storage.collections`) in the manifest and
implement them with `createExtension`:

```ts
// server/index.ts
import { createExtension } from '@atlas-cmdb/extension-sdk/server';

createExtension({
	functions: {
		async summary(_input, ctx) {
			const category = ctx.settings['subnet-category'];
			const assets = await ctx.api.get<{ data: unknown[] }>('assets', { category: String(category) });
			await ctx.api.records('runs').put('last', { at: new Date().toISOString() });
			return { count: assets.data.length };
		}
	}
}).listen();
```

Each call gets `ctx.organization`, `ctx.user` (the person using the UI), `ctx.settings`,
`ctx.api` (Atlas API with a token scoped to this organisation, the approved scopes and the
user's role), `ctx.api.records(collection)` (your own record store; `putMany` writes many
records by key, 500 per request), `ctx.api.members()` (with `member:read`), `ctx.atlasUrl` (for links into Atlas) and `ctx.fetch` (HTTP(S) to hosts
granted with `net:host:` scopes). The UI calls it with `atlas.api.call('summary')`; a page's
`load` function feeds the element's `data`.

Settings are `string`, `secret`, `number`, `boolean`, `select`, `category`, `list` (a
`string[]`), `url` and `credential` (the name of one of the organisation's agent credentials).
To reach an address the customer enters, such as their own Zammad, declare a `url` setting and
the scope `net:setting:<name>`: the host and port of that setting's value are allowed through
the egress gateway for that organisation. An `authorization` header you pass to `ctx.fetch`
goes to the target; the invocation token never does.

A function can answer with a file instead of JSON; Atlas serves it at
`/api/v1/organizations/<org>/extensions/<id>/functions/<fn>` (`atlas.api.fileUrl(fn, input)` in the UI), inline for
images, PDFs and plain text, as a download otherwise (25 MB at most):

```ts
attachment: async ({ id }, ctx) =>
	ctx.file({ contentType: 'application/pdf', filename: 'invoice.pdf', body: await download(id) })
```

To reach devices inside a customer network, use the organisation's
[Atlas agents](https://github.com/atlas-cmdb/agent) instead of `ctx.fetch`: request
`agent:<action>` scopes and run jobs with `ctx.api.agents`. Each agent runs inside that network,
under a policy the customer controls:

```ts
const { results } = await ctx.api.agents.run<{ ip: string; online: boolean }>(
	'net.ping',
	{ targets: ['10.20.0.0/24'], count: 2 },
	{ tags: ['dc1'] }
);
```

`create`, `job`, `results` and `cancel` are there for jobs you follow up yourself. If no online
agent with those tags supports the action and allows its targets, Atlas refuses the job at
once (`AtlasApiError`, status 409) and says why. To pass `credential` (the name of an
organisation credential, or `local:<name>` for one in the agent's config), the extension also
needs `agent:credentials`.

### Lifecycle hooks

Declare `"lifecycle": ["install", "upgrade", "uninstall"]` in the manifest and handle them in
`createExtension`. Atlas calls them per organisation, with a token for the organisation's
approved scopes and no user:

- `install` when the organisation first enables the extension;
- `upgrade` when its data is behind the installed version (after an update, or once new
  scopes are approved);
- `uninstall` before its data is removed.

```ts
createExtension({
	functions: { … },
	lifecycle: {
		async install(ctx) {
			await ctx.api.records('subnets').put('defaults', { prefix: 24 });
		},
		async upgrade(ctx, { from, to }) {
			if (from < '1.1.0') { /* migrate records */ }
		}
	}
}).listen();
```

Hooks get 60 seconds and may be retried, so make them idempotent. A failing `install` leaves the
extension disabled for that organisation with your error message; a failing `upgrade` is
retried later.

Ship the server as an OCI image (any base, runs as non-root with a read-only filesystem,
listens on `PORT`, default 8080) and pin it: `atlas-ext build --image ghcr.io/acme/hello@sha256:…`.

For local development run `npx atlas-ext dev --atlas http://localhost:5173` and set in Atlas:
`SECRET_EXTENSION_RUNTIME=dev` and `SECRET_EXTENSION_DEV_ENDPOINTS={"hello":"http://localhost:4100"}`.

### Background jobs

Declare jobs in the manifest and implement them under `jobs`. Atlas runs each on its schedule
(cron, `@hourly`, `@daily` or `@every 30m`; the organisation can change or clear it on the
extension's Configure page) and on "Run now", one run at a time per organisation, without a
user. `ctx.log` lines are kept with the run (500 at most) and shown with it:

```json
"jobs": [{ "name": "scan", "title": "Scan subnets", "schedule": "@every 1h", "timeoutSeconds": 900 }]
```

```ts
createExtension({
	jobs: {
		async scan(ctx) {
			for (const subnet of ctx.settings.subnets as string[]) {
				const { results } = await ctx.api.agents.run('net.ping', { targets: [subnet] });
				ctx.log(`${subnet}: ${results.length} addresses`);
			}
		}
	}
}).listen();
```

Throwing fails the run with your message. `timeoutSeconds` is 10–3600 (default 600).

### Data for Atlas pages

Core pages can ask an extension for data, without a user (with the organisation's approved
scopes), so viewers see it too:

- `contributes.metrics: { "function": "readings" }`: live readings on an asset page and in
  DCIM. The function gets `{ asset: { id } }` and returns
  `[{ item_id, name, value, unit?, status? }]` (`status`: ok, warning, critical, unknown).
  Atlas polls every 5 seconds and caches answers for 5 seconds.
- `contributes.calendarSources: [{ "id": "tickets", "label": "Tickets", "function": "events" }]`:
  events in the Calendar. The function gets `{ from, to }` (ISO dates) and returns
  `[{ id, title, start, end?, url?, kind?, details? }]`.

Only functions named there can run without a user.

### MCP tools

`contributes.mcpTools: [{ "name": "list_tickets", "description": "…", "function": "tickets",
"input": { "type": "object", "properties": { … } } }]` offers tools to the organisation's MCP
clients as `<id>_<name>` (dashes become underscores). They run on behalf of the MCP user, like
UI calls; `input` is the JSON Schema of the arguments (8 KB at most).

### Using other extensions

Atlas 1.7 and later (`"atlasApi": "^1.7"`). Name the extensions yours needs, or uses when they are
there, with a version range; ask for `extensions:call:<id>` to call the functions they share:

```json
"scopes": ["extensions:call:redfish"],
"dependencies": { "redfish": "^1.2" },
"optionalDependencies": { "zammad": "^1.1" }
```

```ts
const system = await ctx.extensions.call('redfish', 'system-for-asset', { asset: id });
if (ctx.extensions.version('zammad')) {
	// only when Zammad is enabled in this organisation, in a version that fits
}
```

In the UI it is `atlas.extensions.call(…)` and `atlas.extensions.version(…)`.

To let others call a function of yours, mark it in the manifest:
`{ "name": "system-for-asset", "shared": true }`. Its input and answer are then an API: change
them only with a new major version. It runs for the user behind the calling extension, with your
extension's own permissions; without a user (their jobs and hooks) only when it needs no
`permission` beyond `organization:view`. Calls are at most three deep and never go in a circle.

### Inbound endpoints

External systems can call an extension through Atlas (its container stays unreachable from
outside). Declare endpoints:

```json
"inbound": [{ "name": "webhooks", "function": "webhook", "methods": ["POST"] }]
```

Atlas serves them at `/api/v1/organizations/<organization>/extensions/<id>/inbound/<name>/<path…>`. Callers send an inbound
token the organisation creates on the extension's Configure page (`Authorization: Bearer
atlasi_…`). The function runs without a user and gets the method, the rest of the path, the
query, allow-listed headers and the raw body (1 MB at most); it answers
`{ status, headers?, body }` (no redirects or cookies):

```ts
import { createExtension, inboundJson, verifyHmacSignature, type InboundRequest } from '@atlas-cmdb/extension-sdk/server';

createExtension({
	functions: {
		webhook(request: InboundRequest, ctx) {
			const secret = String(ctx.settings['webhook-secret'] ?? '');
			if (!verifyHmacSignature(request.body, secret, request.headers['x-hub-signature-256'], 'sha256='))
				return inboundJson(401, { error: 'bad signature' });
			return inboundJson(204, null);
		}
	}
}).listen();
```

### Per-organisation containers

By default Atlas runs one container per extension version, shared by every organisation; the
invocation token tells each call which organisation it is for. A server part that keeps tenant
data in memory (caches, connections, per-tenant secrets) declares

```json
"runtime": { "isolation": "per-organization" }
```

and gets a container of its own for every organisation that enables it. The runner forwards a
call only when its token is for that organisation, and removes containers that have been idle
for a while (the next call starts them again), so do not rely on memory surviving. The code is
the same in both modes.

## Spreadsheet import

A package takes part in Atlas' spreadsheet import (`atlasApi` 1.3) with `contributes.import`:
the columns it reads, and a non-visual element that plans them in the browser. A UI-only
package needs no server part for it.

```jsonc
"contributes": {
	"import": {
		"element": "my-ext-import",
		"columns": [
			{ "name": "rack", "aliases": ["rack_name"], "description": "Rack name", "text": true },
			{ "name": "face", "description": "front or back", "options": ["front", "back"] },
			{ "name": "part_number", "description": "Matched against the library" }
		]
	}
}
```

- A sheet header matches Atlas' own columns first, then `<package>.<name>`, then a column's name
  or alias. A column named like an Atlas column (`part_number`, `serial_number`, `hostname`, …)
  reads that column instead of adding one. The import template lists the columns, with a
  dropdown for `options`.
- After Atlas checks the file, the import page creates the element hidden, assigns `atlas` and
  calls `planImport(input)` (types `ImportPlannerInput` / `ImportPlannerResult` in
  `@atlas-cmdb/ui`). With Svelte, `export async function planImport(…)` from the component.
- `input.rows` are the rows that fill one of the package's columns or whose category it is
  switched on for. Answer row errors and warnings, `switch_on` (categories, or `row:<n>` for
  that row's category) and `ops`: change-set operations as for `atlas.api.changes`, where
  `row:<n>` is the asset of row `n`.
- Errors block the import. On import Atlas writes its rows, then your switches and operations,
  in one transaction and one change, as the member through the package. Operations may only
  name rows you were given, and cannot delete assets.

## Installing

Atlas instance admins install packages from a registry (**Settings → Extensions → Store**) or
upload an `.atlasx`. Uploads must be signed by a publisher key the instance pins
(`SECRET_EXTENSION_TRUSTED_PUBLISHERS`); registry packages by a key of their publisher listed in
the registry's signed index (or pinned).

## Registries

A registry is a static, signed `index.json` (format in `atlas-index.schema.json`). The official
one is [registry.atlas-cmdb.com](https://registry.atlas-cmdb.com/index.json); private ones are
added to an instance with `SECRET_EXTENSION_REGISTRIES` and their own key. A registry is a
directory you build in CI:

```
registry.json                  { "name": "acme" }
publishers.json                { "acme": { "name": "Acme", "keys": ["<base64 ed25519>"] } }
packages/<id>/package.json     { "name", "description", "publisher", "homepage" }
packages/<id>/<version>.json   one entry per published version (never edited)
```

```sh
# add a released version (verifies the publisher signature)
npx atlas-ext registry entry dist/hello-1.0.0.atlasx --url https://…/hello-1.0.0.atlasx --pub keys/acme.pub --out registry
# sign and write public/index.json + index.json.sig (expires after 30 days: re-sign on a schedule)
npx atlas-ext registry build registry --key "$REGISTRY_KEY_FILE" --out public
npx atlas-ext registry verify public/index.json --pub keys/registry.pub
```

The signature covers `atlas-index-v1\n<sha256 of index.json>`. Atlas refuses an index with an
older `serial` than it has seen, and installs nothing from an expired one. Each version entry
pins the archive's size, sha256 and package digest; Atlas checks them and that the manifest's
id, version, scopes and image match.

## Rules Atlas enforces

- Element tags start with `<id>-`.
- `image` is pinned by `@sha256:` digest; it is required when the package declares `functions`,
  `jobs` or `lifecycle` hooks.
- Functions named in `contributes`, `jobs` and `inbound` are declared in `functions`.
- `scopes` are limited to read scopes (including `member:read`) plus `asset:write`,
  `relation:write`, `note:write`, `net:host:<host>:<port>` for hosts the server part may reach
  through the egress proxy, `net:setting:<name>` for the address in a `url` setting, and
  `agent:<action>` (`net.ping`, `net.tcp_probe`, `net.arp_table`, `dns.lookup`, `snmp.get`,
  `snmp.walk`, `http.request`, `redfish.get`) plus `agent:credentials` for Atlas agent jobs.
  Agent jobs are never available on behalf of a viewer.
- Packages using jobs, providers, MCP tools, inbound endpoints or the new setting types declare
  `"atlasApi": "^1.1"`; packages with `contributes.import` declare `"atlasApi": "^1.3"`;
  packages with a page `description` or that use `atlas.page` declare `"atlasApi": "^1.4"`.
- Archive entries live under `ui/` or `assets/`; no links, at most 500 files, 5 MB per file, 20 MB in total.

## Development

```sh
npm install
npm run build
npm test
```

To release, raise the version in the package's `package.json` and push a tag
`extension-sdk-v<version>` or `ui-v<version>`. The **publish** workflow builds, tests and
publishes that package to npm with provenance.

## Licence

MIT © [ProjectSource V.o.F.](https://projectsource.nl)
