<!--
	A grid column inside a `Row`: `xs`…`xxl` are spans out of 12 from that breakpoint up
	(`'auto'` sizes to the content, `'none'` hides the column).
-->
<script lang="ts" module>
	import type { Snippet } from 'svelte';

	export type ColSpan = number | 'auto' | 'none' | null;

	export type ColProps = {
		xs?: ColSpan;
		sm?: ColSpan;
		md?: ColSpan;
		lg?: ColSpan;
		xl?: ColSpan;
		xxl?: ColSpan;
		/** Full height. */
		fit?: boolean;
		class?: string;
		style?: string;
		children?: Snippet;
	};

	const breakpoints = ['xs', 'sm', 'md', 'lg', 'xl', 'xxl'] as const;
</script>

<script lang="ts">
	import { classes, styleWith } from './css.js';

	let { xs, sm, md, lg, xl, xxl, fit = false, class: className, style, children }: ColProps = $props();

	const spans = $derived({ xs, sm, md, lg, xl, xxl });
	const modifiers = $derived(
		breakpoints.flatMap((bp) => {
			const span = spans[bp];
			if (span === null || span === undefined) return [];
			return typeof span === 'number' ? [`span-${bp}`] : [`${span}-${bp}`];
		})
	);
	const variables = $derived(
		Object.fromEntries(
			breakpoints.map((bp) => {
				const span = spans[bp];
				return [`--_span-${bp}`, typeof span === 'number' ? String(Math.max(1, Math.min(12, span))) : undefined];
			})
		)
	);
</script>

<div class={classes('atlas-col', ...modifiers, fit && 'fit', className)} style={styleWith(style, variables)}>
	{@render children?.()}
</div>

<style>
	.atlas-col {
		box-sizing: border-box;
		flex: 1 0 0%;
		min-width: 0;
	}

	.fit {
		height: 100%;
	}

	.span-xs {
		flex: 0 0 auto;
		width: calc(100% * var(--_span-xs) / 12);
	}
	.auto-xs {
		flex: 0 0 auto;
		width: auto;
	}
	.none-xs {
		display: none;
	}

	@media (min-width: 576px) {
		.span-sm {
			display: block;
			flex: 0 0 auto;
			width: calc(100% * var(--_span-sm) / 12);
		}
		.auto-sm {
			display: block;
			flex: 0 0 auto;
			width: auto;
		}
		.none-sm {
			display: none;
		}
	}

	@media (min-width: 768px) {
		.span-md {
			display: block;
			flex: 0 0 auto;
			width: calc(100% * var(--_span-md) / 12);
		}
		.auto-md {
			display: block;
			flex: 0 0 auto;
			width: auto;
		}
		.none-md {
			display: none;
		}
	}

	@media (min-width: 992px) {
		.span-lg {
			display: block;
			flex: 0 0 auto;
			width: calc(100% * var(--_span-lg) / 12);
		}
		.auto-lg {
			display: block;
			flex: 0 0 auto;
			width: auto;
		}
		.none-lg {
			display: none;
		}
	}

	@media (min-width: 1200px) {
		.span-xl {
			display: block;
			flex: 0 0 auto;
			width: calc(100% * var(--_span-xl) / 12);
		}
		.auto-xl {
			display: block;
			flex: 0 0 auto;
			width: auto;
		}
		.none-xl {
			display: none;
		}
	}

	@media (min-width: 1400px) {
		.span-xxl {
			display: block;
			flex: 0 0 auto;
			width: calc(100% * var(--_span-xxl) / 12);
		}
		.auto-xxl {
			display: block;
			flex: 0 0 auto;
			width: auto;
		}
		.none-xxl {
			display: none;
		}
	}
</style>
