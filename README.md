# Atlas extension SDK

Build, sign and run extensions for [Atlas CMDB](https://atlas-cmdb.com).

| Package | What it is |
| --- | --- |
| [`@atlas-cmdb/extension-sdk`](packages/extension-sdk) | manifest schema, the `atlas-ext` CLI (build, sign, verify, dev) and the server runtime (`/server`) |
| [`@atlas-cmdb/ui`](packages/ui) | the Atlas theme for extension UIs and the types of the `atlas` context |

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
- **Server** (optional): an OCI image, pinned by digest in the manifest. Atlas runs it in
  a locked-down container and calls your `functions`. The container has no database and
  no network: it reads and writes Atlas data through the Atlas API with a short-lived
  token scoped to the organisation and the `scopes` an admin approved.

## Quick start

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
user's role), `ctx.api.records(collection)` (your own record store) and `ctx.fetch` (HTTP(S)
to hosts granted with `net:host:` scopes). The UI calls it with `atlas.api.call('summary')`;
a page's `load` function feeds the element's `data`.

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

Ship the server as an OCI image (any base, runs as non-root with a read-only filesystem,
listens on `PORT`, default 8080) and pin it: `atlas-ext build --image ghcr.io/acme/hello@sha256:…`.

For local development run `npx atlas-ext dev --atlas http://localhost:5173` and set in Atlas:
`SECRET_EXTENSION_RUNTIME=dev` and `SECRET_EXTENSION_DEV_ENDPOINTS={"hello":"http://localhost:4100"}`.

## Installing

An Atlas instance admin uploads the `.atlasx` under **Settings → Extensions**. Atlas only
accepts packages signed by a publisher key it pins (`SECRET_EXTENSION_TRUSTED_PUBLISHERS`).

## Rules Atlas enforces

- Element tags start with `<id>-`.
- `image` is pinned by `@sha256:` digest; it is required when the package declares `functions`.
- `scopes` are limited to read scopes plus `asset:write`, `relation:write`, `note:write`,
  `net:host:<host>:<port>` for hosts the server part may reach through the egress proxy, and
  `agent:<action>` (`net.ping`, `net.tcp_probe`, `net.arp_table`, `dns.lookup`, `snmp.get`,
  `snmp.walk`, `http.request`, `redfish.get`) plus `agent:credentials` for Atlas agent jobs.
  Agent jobs are never available on behalf of a viewer.
- Archive entries live under `ui/` or `assets/`; no links, at most 500 files, 5 MB per file, 20 MB in total.

## Development

```sh
npm install
npm run build
npm test
```

## License

MIT
