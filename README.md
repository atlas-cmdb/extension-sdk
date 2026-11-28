# Atlas extension SDK

Build, sign and run extensions for [Atlas CMDB](https://atlas-cmdb.com).

| Package | What it is |
| --- | --- |
| [`@atlas-cmdb/extension-sdk`](packages/extension-sdk) | manifest schema, the `atlas-ext` CLI (build, sign, verify) and, soon, the server runtime |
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

An Atlas instance admin uploads the `.atlasx` under **Settings → Extensions**. Atlas only
accepts packages signed by a publisher key it pins (`SECRET_EXTENSION_TRUSTED_PUBLISHERS`).

## Rules Atlas enforces

- Element tags start with `<id>-`.
- `image` is pinned by `@sha256:` digest; it is required when the package declares `functions`.
- `scopes` are limited to read scopes plus `asset:write`, `relation:write`, `note:write`, and
  `net:host:<host>:<port>` for hosts the server part may reach through the egress proxy.
- Archive entries live under `ui/` or `assets/`; no links, at most 500 files, 5 MB per file, 20 MB in total.

## Development

```sh
npm install
npm run build
npm test
```

## License

MIT
