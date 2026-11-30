<!--
	A compact search field with an icon: `<SearchBox bind:value={query} placeholder="Find rack…" aria-label="Find rack" />`.
	`--max-width` caps its width (360px).
-->
<script lang="ts" module>
	import type { HTMLInputAttributes } from 'svelte/elements';
	import type { IconName } from './Icon.svelte';

	export type SearchBoxProps = Omit<HTMLInputAttributes, 'value' | 'type'> & {
		value?: string;
		icon?: IconName;
		type?: 'search' | 'text';
		element?: HTMLInputElement;
	};
</script>

<script lang="ts">
	import Icon from './Icon.svelte';

	// svelte-ignore custom_element_props_identifier
	let {
		value = $bindable(''),
		placeholder = 'Search...',
		icon = 'search',
		type = 'search',
		element = $bindable(),
		class: className,
		...rest
	}: SearchBoxProps = $props();
</script>

<label class={['search-box', className]}>
	<Icon {icon} />
	<input bind:this={element} bind:value {type} {placeholder} {...rest} />
</label>

<style>
	.search-box {
		display: flex;
		flex: 1;
		align-items: center;
		gap: 0.4rem;
		box-sizing: border-box;
		min-width: 0;
		max-width: var(--max-width, 360px);
		margin: 0;
		padding: 6px 10px;
		border: 1px solid var(--atlas-color-border, var(--color-border-primary, #d1d9e0));
		border-radius: var(--atlas-radius-lg, 0.75rem);
		background: var(--atlas-color-surface-raised, var(--color-background-secondary, #f6f8fa));
		color: var(--atlas-color-text-muted, var(--color-text-secondary, #59636e));
		font-weight: normal;
		cursor: text;
		transition: border-color 0.15s ease;
	}

	.search-box:focus-within {
		border-color: color-mix(
			in srgb,
			var(--atlas-color-primary, var(--color-primary, #2f6feb)) 50%,
			var(--atlas-color-border, var(--color-border-primary, #d1d9e0))
		);
	}

	input {
		flex: 1;
		min-width: 0;
		margin: 0;
		padding: 0;
		border: 0;
		outline: none;
		background: transparent;
		color: var(--atlas-color-text, var(--color-text-primary, #1f2328));
		font: inherit;
		font-size: 0.8rem;
	}

	input::placeholder {
		color: var(--atlas-color-text-faint, var(--color-text-muted, #818b98));
	}
</style>
