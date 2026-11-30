<!--
	A flex container: `<Flexbox justify="flex-end" gap=".5rem">…</Flexbox>`.
-->
<script lang="ts" module>
	import type { Snippet } from 'svelte';
	import type { HTMLAttributes } from 'svelte/elements';

	type Distribution =
		| 'center'
		| 'space-between'
		| 'space-around'
		| 'space-evenly'
		| 'start'
		| 'end'
		| 'flex-start'
		| 'flex-end'
		| 'stretch'
		| 'baseline';

	export type FlexboxProps = Omit<HTMLAttributes<HTMLElement>, 'children'> & {
		justify?: Distribution | null;
		align?: Distribution | null;
		direction?: 'row' | 'row-reverse' | 'column' | 'column-reverse' | null;
		wrap?: 'nowrap' | 'wrap' | 'wrap-reverse' | null;
		gap?: string | null;
		columnGap?: string | null;
		rowGap?: string | null;
		/** Fills its parent (100% width and height). */
		fit?: boolean;
		inline?: boolean;
		type?: 'div' | 'section' | 'span';
		element?: HTMLElement;
		children?: Snippet;
	};
</script>

<script lang="ts">
	import { styleWith } from './css.js';

	// svelte-ignore custom_element_props_identifier
	let {
		justify,
		align,
		direction,
		wrap,
		gap,
		columnGap,
		rowGap,
		fit = false,
		inline = false,
		type = 'div',
		element = $bindable(),
		style,
		children,
		...rest
	}: FlexboxProps = $props();
</script>

<svelte:element
	this={type}
	bind:this={element}
	style={styleWith(style, {
		display: inline ? 'inline-flex' : 'flex',
		'align-items': align,
		'justify-content': justify,
		'flex-direction': direction,
		'flex-wrap': wrap,
		'column-gap': columnGap,
		'row-gap': rowGap,
		gap,
		width: fit && '100%',
		height: fit && '100%'
	})}
	{...rest}
>
	{@render children?.()}
</svelte:element>
