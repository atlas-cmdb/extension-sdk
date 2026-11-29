# @atlas-cmdb/ui

The Atlas look and the types for [Atlas CMDB](https://atlas-cmdb.com) extension UIs.
Build the extension itself with [`@atlas-cmdb/extension-sdk`](https://www.npmjs.com/package/@atlas-cmdb/extension-sdk).

```sh
npm i -D @atlas-cmdb/ui
```

## Types

Atlas mounts each element an extension contributes and assigns it three properties: `atlas` (the
context below), `data` (the result of the page's `load` function) and `context` (`PageContext`,
`AssetTabContext` or `WidgetContext`, depending on the slot).

```svelte
<svelte:options customElement="hello-card" />
<script lang="ts">
	import type { AtlasContext, WidgetContext } from '@atlas-cmdb/ui';
	let { atlas, context }: { atlas: AtlasContext; context: WidgetContext } = $props();

	const summary = atlas.api.call<{ count: number }>('summary');
</script>

<div class="atlas-card">
	{#await summary then { count }}{count} assets for {atlas.org.name}{/await}
</div>
```

`AtlasContext` gives the organisation and user, `api.call(fn, input)` and `api.fileUrl(fn, input)`
for the extension's server functions, `navigate`, `openAsset`, `toast`, `confirm` and the current
theme mode. `count(element, n)` shows a count badge on an asset tab.

## Theme

Custom elements render in a shadow root, which Atlas' own styles do not reach. Atlas adopts
`@atlas-cmdb/ui/theme.css` into every extension element, so plain HTML (buttons, inputs, selects,
tables, headings) looks like the rest of Atlas in light and dark mode. A few classes cover the
rest: `atlas-card`, `atlas-stack`, `atlas-row`, `atlas-muted`, `atlas-small`, `atlas-error` and
`atlas-badge`. The theme sits in `@layer atlas-base`, so your own styles always win.

Outside Atlas, for example on a local preview page, adopt it yourself:

```ts
import { adoptTheme } from '@atlas-cmdb/ui';
import css from '@atlas-cmdb/ui/theme.css?inline';

adoptTheme(this.shadowRoot!, css);
```

## Licence

MIT © [ProjectSource V.o.F.](https://projectsource.nl). Atlas is a solution by ProjectSource V.o.F.
