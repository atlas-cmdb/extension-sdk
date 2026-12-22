# @atlas-cmdb/ui

The Atlas look, the types and a Svelte 5 component kit for [Atlas CMDB](https://atlas-cmdb.com) extension UIs.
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

## Components

Svelte 5 components with the Atlas look, shipped as source (the `svelte` export condition), so
your extension's build compiles them along with your own elements:

```svelte
<svelte:options customElement={{ tag: 'acme-rooms', shadow: 'none' }} />
<script lang="ts">
	import { Button, Icon, Modal, Toaster, toasts } from '@atlas-cmdb/ui/components';
	// or one file: import Button from '@atlas-cmdb/ui/components/Button.svelte';
	let show = $state(false);
</script>

<Toaster />
<Button variant="primary" onclick={() => (show = true)}><Icon icon="plus-lg" margin="right" />Add room</Button>
<Modal bind:show title="Add room">…</Modal>
```

They work in light DOM (`shadow: 'none'`, inside the Atlas page) and in a shadow root, in light
and dark mode. Colours come from the `--atlas-*` tokens, each falling back to Atlas' own theme
variable (e.g. `var(--atlas-color-border, var(--color-border-primary))`). Overlays (Modal,
Dropdown, Tooltip, PopupMenu, Toaster, FloatingActionButton) use the browser's top layer
(`<dialog>` / `popover`), so no clipped or transformed ancestor hides them.

Icons are [Bootstrap Icons](https://icons.getbootstrap.com) by name. Atlas loads the icon font on
every page and hands its rules to extension elements; on a local preview page, import
`@atlas-cmdb/ui/icons.css` (and adopt it into the element's shadow root).

| Component | Props (snippets in *italics*) |
| --- | --- |
| `Button` | `variant` (default, primary, secondary, success, warning, danger, info, transparent), `size` (xs–xxl), `transparent`, `round`, `pill`, `block`, `flex`, `fit`, `padding`, `loading`, `active`, `disabled`, `href`, `type`, `form`, `justify`, `align`, `class`, any button attribute; *children({ hover })*; CSS `--text`, `--bg`, `--padding` |
| `Icon` | `icon`, `fallback`, `margin` (left, right, top, bottom), `color`, `rotation`, `spin`, `title`, `aria-label`, `class`, `style` |
| `Input` | `type` (text, number, email, …, hidden, select, checkbox, textarea, file), `name`, `label`, `description`, `descriptionAsTooltip`, `info`, `required`, `readonly`, `wrapperStyle`, `block`, `bind:value`, `bind:element`, plus the control's props (`options`, `placeholder`, `rows`, `accept`, `min`, `onchange`…); CSS `--mb` |
| `FieldShell` | `name`, `type`, `label`, `description`, `descriptionAsTooltip`, `info`, `for`, `required`, `readonly`, `wrapperStyle`, `block`; *children*. Inner controls with class `form-control` get the input look |
| `CheckboxInput` | `variant` (slider, checkbox), `bind:value`, `name` (posts `true`/`false`), `disabled`, `onchange`; *children* (label) |
| `SelectInput`, `TextareaInput`, `FileInput` | the controls behind `Input` (`options`/`placeholder`/`multiple`; `rows`/`autoscale`/`minRows`; `accept`/`multiple`/`onupload`/`showUploadList`) |
| `SearchBox` | `bind:value`, `size` (sm for toolbars, lg for the search bar above a list), `placeholder`, `icon`, `aria-label`, `name`; CSS `--max-width` |
| `Flexbox` | `justify`, `align`, `direction`, `wrap`, `gap`, `columnGap`, `rowGap`, `fit`, `inline`, `type`, `bind:element`, any attribute |
| `Section` | `title`, `description` (text or snippet), `collapsible`, `bind:show`, `padding`, `fit`, `breakpoints`, `type`, `id`, `class`, `style`; *headerPrefix*, *headerSuffix({ show })* |
| `Card` | `title`, `description`, `topTitle`, `size`, `variant`, `color`, `fit`, `href`, `onclick`, `onHeaderClick`, `headerStyle`, `bind:cardElement`, `class`, `style`; *prefix*, *header* (beside the title) |
| `Page` | `title`, `description`, `show_title`, `fit`; *prefix*, *suffix* (actions) |
| `Row` / `Col` | Row: `gutters`, `fit`; Col: `xs` `sm` `md` `lg` `xl` `xxl` (1–12, `auto`, `none`), `fit` |
| `Table` / `Item` | Table: `columns`, `rows`, `style`, `wrapperStyle`; *head* (header cells). Item: `type` (row, header, data, none), `data`, `onclick(event, data)`, `colspan` |
| `DataGrid` | `columns` (`{ id, header, value?, cell?, sortable?, sortFirst?, width?, minWidth?, grow?, align?, muted?, wrap?, hideBelow?, list? }`), `rows` (null while loading), `label`, `rowKey`, `loading`, `error`, `empty` (text or snippet), `search`, `bind:sort`, `onsort` (the server sorts), `pageSize`, `onmore` and `total` (the server pages), `onactivate(row)`, `href(row)`, `plain`, `labels`; *details(row)* |
| `StatusBadge` | `label` or *children*, `variant` (default, primary, secondary, info, success, warning, danger), `size` (xs, sm, md), `icon`, `dot`, `title`, `class` |
| `EmptyState` | `title`, `description` (text or snippet), `icon`, `compact`, `class`; *actions* |
| `Tabs` | `tabs` (`{ value, label, count? }` or `{ href, label, exact? }`), `bind:selected`, `onchange`, `variant` (pill, underline), `aria-label`, `class` |
| `Progress` | `value`, `max`, `type` (bar, steps, circle), `stepCount`, `barHeight`, `progressColor`; CSS `--bar`, `--bg` |
| `Markdown` | `value` (GitHub-flavoured Markdown, sanitised with DOMPurify) |
| `ProfileButton` | `profile` (`given_name`, `family_name`, `email`, `profile_picture`), `elements`, `imageStyle`; *subtitle*, *tooltip*; CSS `--text` |
| `Modal` | `bind:show`, `title`, `description`, `dismissible`, `self_dismiss`, `closeLabel`, `padding`, `alignVertical`, `unstyled`, `onclose`, `id`, `class`, `style`; *footer({ close })*, *header({ close })*; CSS `--width`, `--height`, `--max-width` |
| `Dropdown` | `bind:show`, `icon`, `alignHorizontal`, `alignVertical`, `hideOnClick`, `spacing`, `styleButton`, `class`, `style` and any `Button` prop; *menu*, *button_children({ show })*; CSS `--width` |
| `Tooltip` | `text` (text or snippet), `position`, `trigger` (hover, focus, click), `delay`, `textSize`, `shortcut`, `target`, `disablePointerEvents` |
| `PopupMenu` | `open`, `x`, `y`, `label`, `items` (`{ id, label, icon?, href?, onselect?, disabled?, danger?, group? }`), `onclose` |
| `FloatingPanel` | `id`, `title`, `icon`, `corner`, `width`, `onclose`, `closeLabel`, `class`; *children*. `use:floatingPanelObstacle={{ id, margin }}` marks what panels avoid; CSS `--floating-panel-inset` |
| `Popout` | `bind:open`, `bind:host`, `name`, `title`, `width`, `height`, `class`, `onblocked`; *children(scope)*, *placeholder({ focus, close, window, popped })* |
| `FloatingActionButton` | `label`, `icon`, `variant` and any `Button` prop; CSS `--fab-offset-bottom` |
| `Toaster` | mount once; shows `toasts.push({ message, title?, variant?, duration?, progress?, icon?, actions?, onclick? })` |

### Lists of data

Use `DataGrid` for lists of records; `Table` / `Item` stay for free-form tables. Columns and rows
are enough: loading, empty and "nothing matches" states, sorting, "Show more" after 100 rows and
keyboard access come with it.

```svelte
<script lang="ts">
	import { DataGrid, SearchBox, StatusBadge, type DataGridColumn } from '@atlas-cmdb/ui/components';

	let rows = $state<Room[]>(); // undefined: still loading
	let search = $state('');
	const columns: DataGridColumn<Room>[] = [
		{ id: 'name', header: 'Name', sortable: true, grow: 2, list: 'title' },
		{ id: 'state', header: 'State', cell: state, width: 120, list: 'status' },
		{ id: 'devices', header: 'Devices', value: (room) => room.devices.length, align: 'end', hideBelow: 700 }
	];
</script>

{#snippet state(room: Room)}<StatusBadge label={room.state} variant="success" />{/snippet}

<SearchBox size="lg" bind:value={search} />
<DataGrid label="Rooms" {columns} {rows} {search} empty="No rooms yet" onactivate={(room) => open(room)} />
```

- **Cells** show the row's property named like the column's `id`, or `value(row)`, or a `cell` snippet.
  With a `cell`, give a `value` too if the column sorts or should be found by `search`.
- **Server-side lists**: `onsort` hands the sort to your function, `onmore` fetches the next page.
- **Phones**: give columns a `list` role (`title`, `status`, `meta`, `end`) and rows narrower than
  560 px become two lines. The headers, and so sorting, are not shown there.

Helpers from `@atlas-cmdb/ui/components`: `toasts` (`push`, `delete`, `clear`, `list`, store
`subscribe`), `theme` (a store of `'light' | 'dark'` that follows `<html data-theme>`),
`renderMarkdown`, `markdownToPlainText`, and the placement math (`placeFloating`, `placeAtPoint`).

## Licence

MIT © [ProjectSource V.o.F.](https://projectsource.nl). Atlas is a solution by ProjectSource V.o.F.
