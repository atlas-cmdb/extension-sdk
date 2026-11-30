<!--
	A table with a sticky header. Header cells go in the `head` snippet, rows as children:

	<Table>
		{#snippet head()}<Item type="header">Name</Item><Item type="header">Size</Item>{/snippet}
		{#each rooms as room}<Item type="row"><Item>{room.name}</Item><Item>{room.size}</Item></Item>{/each}
	</Table>

	Or pass `columns` and `rows` for a plain data table.
-->
<script lang="ts" module>
	import type { Snippet } from 'svelte';

	export type TableColumn = string | { name: string; property?: string };
	export type TableRow = Record<string, unknown> | string;

	export type TableProps = {
		columns?: TableColumn[];
		rows?: TableRow[];
		/** Header cells (`<Item type="header">`), rendered in one header row. */
		head?: Snippet;
		children?: Snippet;
		style?: string;
		wrapperStyle?: string;
		class?: string;
	};
</script>

<script lang="ts">
	import { classes } from './css.js';

	let { columns = [], rows = [], head, children, style, wrapperStyle, class: className }: TableProps = $props();

	let wrapper = $state<HTMLDivElement>();
	let overflowing = $state(false);

	const cell = (row: TableRow, column: TableColumn) => {
		if (typeof row === 'string') return row;
		const key = typeof column === 'string' ? column : (column.property ?? column.name);
		const value = row[key];
		return value === null || value === undefined ? '' : String(value);
	};

	// A wrapper that scrolls takes focus, so the keyboard can scroll it too.
	$effect(() => {
		const element = wrapper;
		if (!element) return;
		const measure = () => {
			overflowing = element.scrollHeight > element.clientHeight || element.scrollWidth > element.clientWidth;
		};
		measure();
		const observer = new ResizeObserver(measure);
		observer.observe(element);
		if (element.firstElementChild) observer.observe(element.firstElementChild);
		return () => observer.disconnect();
	});
</script>

<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
<div class={classes('atlas-table', className)} bind:this={wrapper} style={wrapperStyle} tabindex={overflowing ? 0 : undefined}>
	<table {style}>
		{#if columns.length || head}
			<thead>
				{#if columns.length}
					<tr>
						{#each columns as column, i (i)}
							<th>{typeof column === 'string' ? column : column.name}</th>
						{/each}
					</tr>
				{/if}
				{#if head}<tr>{@render head()}</tr>{/if}
			</thead>
		{/if}
		<tbody>
			{#each rows as row, r (r)}
				<tr>
					{#each columns as column, c (c)}<td>{cell(row, column)}</td>{/each}
				</tr>
			{/each}
			{@render children?.()}
		</tbody>
	</table>
</div>

<style>
	.atlas-table {
		max-width: 100%;
		overflow: auto;
		scrollbar-width: thin;
	}

	.atlas-table:focus-visible {
		outline: 2px solid var(--atlas-color-primary, var(--color-primary, #2f6feb));
		outline-offset: 2px;
	}

	table {
		width: 100%;
		margin: 0;
		border-collapse: collapse;
		border-spacing: 0;
		background: var(--bg, transparent);
		text-align: left;
		vertical-align: top;
		white-space: nowrap;
	}

	thead {
		position: sticky;
		top: 0;
		z-index: 1;
		vertical-align: bottom;
		background: var(--bg-header, var(--bg, var(--card-bg, var(--atlas-color-surface, var(--color-background-primary, #fff)))));
		box-shadow: 0 1px 0 0 var(--atlas-color-border, var(--color-border-primary, #d1d9e0));
	}

	table :global(th) {
		padding: 0.5rem;
		border: 0;
		font-weight: 600;
		text-align: inherit;
		vertical-align: middle;
		white-space: nowrap;
	}

	table :global(td) {
		padding: 0.5rem;
		border: 0;
		border-bottom: 1px solid color-mix(in srgb, var(--atlas-color-border, var(--color-border-primary, #d1d9e0)) 60%, transparent);
		vertical-align: middle;
		white-space: nowrap;
	}

	tbody :global(tr) {
		transition: background-color 0.12s ease;
	}

	tbody :global(tr:hover) {
		background: var(--atlas-color-surface-sunken, var(--color-background-tertiary, #eef1f4));
	}

	tbody :global(tr:last-child td) {
		border-bottom: 0;
	}
</style>
