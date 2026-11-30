<!--
	A table part for `Table`: `type="row"` is a row, `type="header"` a header cell, the default a
	data cell. `onclick(event, data)` makes it clickable.
-->
<script lang="ts" module>
	import type { Snippet } from 'svelte';

	export type ItemType = 'row' | 'data' | 'header' | 'none';

	export type ItemProps = {
		type?: ItemType;
		/** Shown when there are no children, and passed to `onclick`. */
		data?: object | string | number;
		onclick?: (event: MouseEvent, data?: object | string | number) => unknown;
		colspan?: number | null;
		id?: string | number;
		class?: string;
		style?: string;
		children?: Snippet;
	};
</script>

<script lang="ts">
	import { classes, styleWith } from './css.js';

	let { type = 'data', data, onclick, colspan, id, class: className, style, children }: ItemProps = $props();

	const handle = $derived(onclick ? (event: MouseEvent) => onclick(event, data) : undefined);
	const cellStyle = $derived(styleWith(style, { cursor: onclick && 'pointer' }));
	const span = $derived(colspan === null || colspan === undefined || Number.isNaN(Number(colspan)) ? undefined : Number(colspan));
</script>

{#snippet content()}
	{#if children}{@render children()}{:else}{data ?? ''}{/if}
{/snippet}

<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
{#if type === 'row'}
	<tr id={id?.toString()} class={classes(className)} style={cellStyle} onclick={handle}>{@render content()}</tr>
{:else if type === 'header'}
	<th id={id?.toString()} class={classes(className)} style={cellStyle} colspan={span} onclick={handle}>{@render content()}</th>
{:else if type === 'none'}
	<div id={id?.toString()} class={classes(className)} {style}>{@render content()}</div>
{:else}
	<td id={id?.toString()} class={classes(className)} style={cellStyle} colspan={span} onclick={handle}>{@render content()}</td>
{/if}
