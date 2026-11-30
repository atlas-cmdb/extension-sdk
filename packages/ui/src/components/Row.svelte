<!--
	A 12-column grid row: `<Row><Col xs={12} md={6}>…</Col><Col xs={12} md={6}>…</Col></Row>`.
	Breakpoints (viewport width): sm 576px, md 768px, lg 992px, xl 1200px, xxl 1400px. Gutters
	come from `--gutter-x` / `--gutter-y` (1.5rem).
-->
<script lang="ts" module>
	import type { Snippet } from 'svelte';

	export type RowProps = {
		/** `false` removes the gutters. */
		gutters?: boolean;
		/** Full height. */
		fit?: boolean;
		class?: string;
		style?: string;
		children?: Snippet;
	};
</script>

<script lang="ts">
	import { classes } from './css.js';

	let { gutters = true, fit = false, class: className, style, children }: RowProps = $props();
</script>

<div class={classes('atlas-row', !gutters && 'no-gutters', fit && 'fit', className)} {style}>
	{@render children?.()}
</div>

<style>
	.atlas-row {
		--_gutter-x: var(--gutter-x, 1.5rem);
		--_gutter-y: var(--gutter-y, 1.5rem);
		display: flex;
		flex-wrap: wrap;
		row-gap: var(--_gutter-y);
		margin-inline: calc(-0.5 * var(--_gutter-x));
	}

	.atlas-row:not(:last-child) {
		margin-bottom: var(--mb, var(--atlas-space-md, 1rem));
	}

	.atlas-row.no-gutters {
		--_gutter-x: 0px;
		--_gutter-y: 0px;
	}

	.atlas-row.fit {
		height: 100%;
	}

	/* zero specificity, so a Col's own width wins */
	:where(.atlas-row) > :global(*) {
		box-sizing: border-box;
		flex-shrink: 0;
		width: 100%;
		max-width: 100%;
		padding-inline: calc(0.5 * var(--_gutter-x));
	}
</style>
