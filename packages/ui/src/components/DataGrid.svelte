<!--
	A data table that needs only columns and rows; sorting, searching, loading, empty and error
	states, "show more", expandable rows and a phone layout are built in:

	<DataGrid
		label="Rooms"
		rows={rooms}
		columns={[{ id: 'name', header: 'Name', sortable: true }, { id: 'size', header: 'Size', width: 100 }]}
		onactivate={(room) => open(room)}
	/>

	`rows` undefined or null means they are still loading. A column shows the row's property named
	like its `id`, or `value(row)`, or renders its `cell` snippet. Rows sort and search in the
	browser; when a server does that, pass `onsort` (and `onmore` for the next page).
-->
<script lang="ts" module>
	import type { Snippet } from 'svelte';
	import type { GridSort, GridValue, SortDirection } from './data-grid.js';

	export type { GridSort, GridValue, SortDirection } from './data-grid.js';

	export type DataGridColumn<T> = {
		/** Stable key, and the row's property to show when there is no `value`. */
		id: string;
		header: string;
		/** What the column sorts and searches by, and its text when there is no `cell`. */
		value?: (row: T) => GridValue;
		/** Renders the cell. */
		cell?: Snippet<[T]>;
		sortable?: boolean;
		/** Direction of the first click on the header (default `asc`). */
		sortFirst?: SortDirection;
		/** Fixed width in pixels; otherwise the column grows from `minWidth` (128) by `grow` (1). */
		width?: number;
		minWidth?: number;
		grow?: number;
		align?: 'start' | 'center' | 'end';
		/** Secondary text colour. */
		muted?: boolean;
		/** Break long text over lines instead of cutting it off. */
		wrap?: boolean;
		/** Leave the column out while the grid is narrower than this many pixels. */
		hideBelow?: number;
		/**
		 * Its part of a two-line row on a phone: `title` and `status` on the first line, `meta` and
		 * `end` on the second. Columns without one are left out there; a grid without any scrolls.
		 */
		list?: 'title' | 'status' | 'meta' | 'end';
	};

	export type DataGridLabels = {
		loading: string;
		noMatches: string;
		more: string;
		/** Below the rows while there are more; `total` is undefined when nobody knows it. */
		shown: (count: number, total?: number) => string;
	};

	export type DataGridProps<T> = {
		columns: DataGridColumn<T>[];
		/** undefined or null: still loading. */
		rows?: readonly T[] | null;
		/** Accessible name of the table. */
		label: string;
		/** Identifies a row (default: its `id`, else its position). */
		rowKey?: (row: T) => string | number;
		/** Rows are being fetched again: the current ones stay, dimmed. */
		loading?: boolean;
		/** Shown above the rows. */
		error?: string | null;
		/** Shown when there are no rows. */
		empty?: string | Snippet;
		/** Only rows that hold every word of this text. */
		search?: string;
		sort?: GridSort | null;
		/** The server sorts: called with the new sort, and rows stay in the order given. */
		onsort?: (sort: GridSort) => void;
		/** Rows shown before "Show more" (default 100). */
		pageSize?: number;
		/** The server has more rows: fetches the next page. */
		onmore?: (() => unknown) | null;
		/** All rows the server has, when known. */
		total?: number;
		/** Click or Enter on a row. */
		onactivate?: (row: T) => void;
		/** Where a row leads; makes its first cell a real link. */
		href?: (row: T) => string | null | undefined;
		/** Content below a row that opens and closes with it. */
		details?: Snippet<[T]>;
		/** Without border and background, for inside a card. */
		plain?: boolean;
		labels?: Partial<DataGridLabels>;
		class?: string;
		style?: string;
	};
</script>

<script lang="ts" generics="T">
	import Button from './Button.svelte';
	import EmptyState from './EmptyState.svelte';
	import Icon from './Icon.svelte';
	import { classes } from './css.js';
	import { cellText, columnValue, gridMinWidth, gridTracks, nextSort, searchRows, sortRows } from './data-grid.js';

	let {
		columns,
		rows,
		label,
		rowKey,
		loading = false,
		error,
		empty = 'Nothing here yet',
		search = '',
		sort = $bindable(null),
		onsort,
		pageSize = 100,
		onmore,
		total,
		onactivate,
		href,
		details,
		plain = false,
		labels = {},
		class: className,
		style
	}: DataGridProps<T> = $props();

	/** Narrower than this, a grid with `list` columns shows two-line rows. */
	const NARROW = 560;
	const INTERACTIVE = 'a, button, input, select, textarea, label';

	const L = $derived({
		loading: 'Loading…',
		noMatches: 'Nothing matches',
		more: 'Show more',
		shown: (count: number, all?: number) => (all === undefined ? `${count} shown` : `${count} of ${all} shown`),
		...labels
	});

	let width = $state(0);
	let pages = $state(1);
	let opened = $state<(string | number)[]>([]);

	const narrow = $derived(width > 0 && width < NARROW && columns.some((column) => column.list));
	const shownColumns = $derived(
		narrow
			? columns.filter((column) => column.list)
			: columns.filter((column) => !column.hideBelow || !width || width >= column.hideBelow)
	);
	/** The cell that carries the row's link or button. */
	const mainColumn = $derived(shownColumns.find((column) => column.list === 'title') ?? shownColumns[0]);
	const clickable = $derived(Boolean(onactivate || href || details));

	const found = $derived(searchRows(rows ?? [], columns, search));
	const sorted = $derived.by(() => {
		const column = onsort ? undefined : columns.find((item) => item.id === sort?.column);
		return column && sort ? sortRows(found, column, sort.direction) : found;
	});
	// A server hands out its own pages.
	const visible = $derived(onmore || onsort ? sorted : sorted.slice(0, pages * pageSize));
	const hasMore = $derived(Boolean(onmore) || visible.length < sorted.length);

	// Another search starts at the first page again.
	$effect(() => {
		void search;
		pages = 1;
	});

	const keyOf = (row: T, index: number) =>
		rowKey ? rowKey(row) : ((row as { id?: string | number } | null)?.id ?? index);

	function changeSort(column: DataGridColumn<T>) {
		sort = nextSort(sort, column, Boolean(onsort));
		if (sort) onsort?.(sort);
	}

	function activate(row: T, key: string | number) {
		if (details) opened = opened.includes(key) ? opened.filter((item) => item !== key) : [...opened, key];
		onactivate?.(row);
	}

	/** A click anywhere on the row counts, except on a control in it or while selecting text. */
	function clickRow(event: MouseEvent, row: T, key: string | number) {
		if (!clickable || (event.target as Element).closest(INTERACTIVE) || getSelection()?.type === 'Range') return;
		const link = href?.(row);
		if (link && (event.metaKey || event.ctrlKey)) window.open(link, '_blank', 'noopener');
		else if (onactivate || details) activate(row, key);
		else (event.currentTarget as Element).querySelector<HTMLElement>('.main')?.click();
	}

	/** Follow the link itself for a new tab, or when nothing else handles the row. */
	function clickLink(event: MouseEvent, row: T, key: string | number) {
		if (event.metaKey || event.ctrlKey || event.shiftKey || !(onactivate || details)) return;
		event.preventDefault();
		activate(row, key);
	}

	const ariaSort = (column: DataGridColumn<T>) =>
		!column.sortable ? undefined : sort?.column !== column.id ? 'none' : sort.direction === 'asc' ? 'ascending' : 'descending';
</script>

<div class={classes('atlas-grid', plain && 'plain', narrow && 'narrow', className)} {style} bind:clientWidth={width}>
	{#if error}
		<div class="message error" role="alert"><Icon icon="exclamation-triangle" margin="right" />{error}</div>
	{/if}

	{#if rows?.length === 0 && !loading && !error}
		{#if typeof empty === 'string'}<EmptyState title={empty} compact />{:else}{@render empty()}{/if}
	{:else if rows?.length && !visible.length}
		<EmptyState icon="search" title={L.noMatches} compact />
	{:else if visible.length || loading || !error}
		<div class="scroller">
			<div
				class="table"
				role="table"
				aria-label={label}
				aria-busy={loading || !rows || undefined}
				style:--_tracks="{gridTracks(shownColumns)}{details && !narrow ? ' 40px' : ''}"
				style:--_min-width={narrow ? undefined : `${gridMinWidth(shownColumns) + (details ? 40 : 0)}px`}
			>
				<div class="row head" role="row">
					{#each shownColumns as column (column.id)}
						<div class="cell align-{column.align ?? 'start'}" role="columnheader" aria-sort={ariaSort(column)}>
							{#if column.sortable}
								<button type="button" class="sort" class:active={sort?.column === column.id} onclick={() => changeSort(column)}>
									<span class="text">{column.header}</span>
									<Icon
										icon={sort?.column !== column.id ? 'arrow-down-up' : sort.direction === 'asc' ? 'arrow-up' : 'arrow-down'}
									/>
								</button>
							{:else}
								<span class="text">{column.header}</span>
							{/if}
						</div>
					{/each}
				</div>

				{#if !visible.length}
					<!-- the first rows are on their way -->
					<span class="hidden" role="status">{L.loading}</span>
					{#each { length: 5 } as _, index (index)}
						<div class="row" aria-hidden="true">
							{#each shownColumns as column (column.id)}
								<div class="cell {column.list ?? ''}"><span class="skeleton"></span></div>
							{/each}
						</div>
					{/each}
				{:else}
					<div class="body" class:loading role="rowgroup">
						{#each visible as row, index (keyOf(row, index))}
							{@const key = keyOf(row, index)}
							{@const open = opened.includes(key)}
							{@const link = href?.(row)}
							<!-- The keyboard uses the link or button in the row's main cell. -->
							<!-- svelte-ignore a11y_click_events_have_key_events, a11y_interactive_supports_focus -->
							<div class="row" class:clickable class:open role="row" onclick={(event) => clickRow(event, row, key)}>
								{#each shownColumns as column (column.id)}
									{@const text = column.cell ? undefined : cellText(columnValue(row, column))}
									<div
										class="cell align-{column.align ?? 'start'} {column.list ?? ''}"
										class:muted={column.muted}
										class:wrap={column.wrap}
										role="cell"
										title={column.wrap ? undefined : text}
									>
										{#if column === mainColumn && link}
											<a class="main text" href={link} onclick={(event) => clickLink(event, row, key)}>
												{#if column.cell}{@render column.cell(row)}{:else}{text}{/if}
											</a>
										{:else if column === mainColumn && (onactivate || details)}
											<button
												type="button"
												class="main text"
												aria-expanded={details ? open : undefined}
												onclick={() => activate(row, key)}
											>
												{#if column.cell}{@render column.cell(row)}{:else}{text}{/if}
											</button>
										{:else if column.cell}
											{@render column.cell(row)}
										{:else}
											<span class="text">{text}</span>
										{/if}
									</div>
								{/each}
								{#if details && !narrow}
									<div class="cell align-center muted" aria-hidden="true"><Icon icon={open ? 'chevron-up' : 'chevron-down'} /></div>
								{/if}
							</div>
							{#if details && open}
								<div class="details" role="row"><div role="cell">{@render details(row)}</div></div>
							{/if}
						{/each}
					</div>
				{/if}
			</div>
		</div>

		{#if visible.length && hasMore}
			<div class="footer">
				<span>{L.shown(visible.length, onmore ? total : sorted.length)}</span>
				<Button size="sm" {loading} onclick={() => (onmore ? onmore() : (pages += 1))}>{L.more}</Button>
			</div>
		{/if}
	{/if}
</div>

<style>
	.atlas-grid {
		--_border: var(--atlas-color-border, var(--color-border-primary, #d1d9e0));
		--_divider: color-mix(in srgb, var(--_border) 60%, transparent);
		--_surface: var(--atlas-color-surface-raised, var(--color-background-secondary, #f6f8fa));
		--_hover: var(--atlas-color-surface-sunken, var(--color-background-tertiary, #eef1f4));
		--_muted: var(--atlas-color-text-muted, var(--color-text-secondary, #59636e));
		--_primary: var(--atlas-color-primary, var(--color-primary, #2f6feb));
		--_pad: 1rem;
		box-sizing: border-box;
		width: 100%;
		min-width: 0;
		overflow: hidden;
		border: 1px solid var(--_border);
		border-radius: var(--atlas-radius-lg, 0.75rem);
		background: color-mix(in srgb, var(--_surface) 96%, transparent);
		color: var(--atlas-color-text, var(--color-text-primary, #1f2328));
		font-size: 0.875rem;
		line-height: 1.4;
	}

	.plain {
		--_pad: 0.5rem;
		border: 0;
		border-radius: 0;
		background: none;
	}

	.scroller {
		overflow-x: auto;
		scrollbar-width: thin;
	}

	.table {
		min-width: var(--_min-width);
	}

	.row {
		display: grid;
		grid-template-columns: var(--_tracks);
		align-items: center;
		box-sizing: border-box;
		min-height: 2.9rem;
		padding: 0 calc(var(--_pad) - 0.5rem);
		transition: background-color 0.12s ease;
	}

	.row + .row,
	.body .row:not(:first-child),
	.head + .body,
	.head ~ .row {
		border-top: 1px solid var(--_divider);
	}

	.head {
		min-height: 2.6rem;
		color: var(--_muted);
		font-size: 0.8125rem;
		font-weight: 600;
	}

	.body {
		transition: opacity 0.15s ease;
	}

	/* late enough that a quick answer does not flicker */
	.body.loading {
		opacity: 0.55;
		transition-delay: 0.2s;
	}

	.body .row:hover,
	.row.open {
		background: var(--_hover);
	}

	.clickable {
		cursor: pointer;
	}

	.cell {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		box-sizing: border-box;
		min-width: 0;
		padding: 0.4rem 0.5rem;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.align-center {
		justify-content: center;
	}

	.align-end {
		justify-content: flex-end;
		text-align: end;
		font-variant-numeric: tabular-nums;
	}

	.muted {
		color: var(--_muted);
	}

	.wrap,
	.wrap .text {
		overflow-wrap: anywhere;
		white-space: normal;
	}

	.text {
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
	}

	.main,
	.sort {
		margin: 0;
		padding: 0;
		border: 0;
		border-radius: 0.25rem;
		background: none;
		color: inherit;
		font: inherit;
		line-height: inherit;
		text-align: start;
		text-decoration: none;
		cursor: pointer;
	}

	.main {
		display: block;
		font-weight: 500;
	}

	.main:hover,
	.sort:hover {
		background: none;
	}

	.clickable:hover .main {
		color: var(--_primary);
	}

	/* inside, as cells cut off what sticks out */
	.main:focus-visible,
	.sort:focus-visible {
		outline: 2px solid var(--_primary);
		outline-offset: -2px;
	}

	.sort {
		display: inline-flex;
		align-items: center;
		gap: 0.375rem;
		min-width: 0;
	}

	/* the arrow goes before the text, so header and values line up */
	.align-end .sort {
		flex-direction: row-reverse;
	}

	.sort.active {
		color: var(--atlas-color-text, var(--color-text-primary, #1f2328));
	}

	.sort :global(.atlas-icon) {
		font-size: 0.75em;
		opacity: 0;
		transition: opacity 0.12s ease;
	}

	.sort:hover :global(.atlas-icon),
	.sort:focus-visible :global(.atlas-icon) {
		opacity: 0.6;
	}

	.sort.active :global(.atlas-icon) {
		opacity: 1;
	}

	.details {
		padding: 0.25rem var(--_pad) 0.75rem;
		background: var(--_hover);
	}

	.message {
		padding: 0.75rem var(--_pad);
	}

	.error {
		color: var(--atlas-color-danger, var(--color-danger, #d1242f));
	}

	.message + .scroller {
		border-top: 1px solid var(--_divider);
	}

	.footer {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 1rem;
		padding: 0.5rem var(--_pad);
		border-top: 1px solid var(--_divider);
		color: var(--_muted);
		font-size: 0.8125rem;
	}

	.skeleton {
		width: 60%;
		height: 0.7rem;
		border-radius: 0.35rem;
		background: var(--_border);
		animation: atlas-grid-pulse 1.4s ease-in-out infinite;
	}

	@keyframes atlas-grid-pulse {
		50% {
			opacity: 0.4;
		}
	}

	.narrow .head {
		display: none;
	}

	.hidden {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
		white-space: nowrap;
	}

	/* Two-line rows on a phone: title and status, then the facts. */
	.narrow .row:not(.head) {
		display: flex;
		flex-wrap: wrap;
		gap: 0.2rem 0.6rem;
		padding: 0.65rem var(--_pad);
	}

	.narrow .row:not(.head)::before {
		order: 3;
		flex-basis: 100%;
		content: '';
	}

	.narrow .row:not(.head) .cell {
		padding: 0;
	}

	.narrow .title {
		order: 1;
		flex: 1 1 0;
	}

	.narrow .status {
		order: 2;
		flex: none;
	}

	.narrow .row:not(.head) :is(.meta, .end) {
		order: 4;
		color: var(--_muted);
		font-size: 0.8125rem;
	}

	.narrow .row:not(.head) .cell.end {
		order: 5;
		margin-inline-start: auto;
	}

	@media (prefers-reduced-motion: reduce) {
		.skeleton {
			animation: none;
		}
	}
</style>
