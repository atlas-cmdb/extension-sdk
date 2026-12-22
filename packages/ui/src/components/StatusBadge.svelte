<!--
	A status pill: `<StatusBadge label="Active" variant="success" dot />`. Text comes from `label`
	or the children; the colour is never the only signal, so always give it a text.
-->
<script lang="ts" module>
	import type { Snippet } from 'svelte';
	import type { IconName } from './Icon.svelte';

	export type StatusVariant = 'default' | 'primary' | 'secondary' | 'info' | 'success' | 'warning' | 'danger';

	export type StatusBadgeProps = {
		label?: string;
		variant?: StatusVariant;
		size?: 'xs' | 'sm' | 'md';
		icon?: IconName;
		/** A dot in the badge's colour before the text. */
		dot?: boolean;
		title?: string;
		class?: string;
		children?: Snippet;
	};
</script>

<script lang="ts">
	import Icon from './Icon.svelte';
	import { classes } from './css.js';

	let {
		label,
		variant = 'default',
		size = 'sm',
		icon,
		dot = false,
		title,
		class: className,
		children
	}: StatusBadgeProps = $props();
</script>

<span class={classes('atlas-status', variant, size, className)} {title}>
	{#if dot}<span class="dot" aria-hidden="true"></span>{/if}
	{#if icon}<Icon {icon} />{/if}
	<span>{#if children}{@render children()}{:else}{label}{/if}</span>
</span>

<style>
	.atlas-status {
		--_text: var(--atlas-color-text, var(--color-text-primary, #1f2328));
		--_status: var(--atlas-color-text-muted, var(--color-text-secondary, #59636e));
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: 0.35rem;
		box-sizing: border-box;
		width: fit-content;
		max-width: 100%;
		border: 1px solid color-mix(in srgb, var(--_status) 32%, transparent);
		border-radius: 999px;
		background: color-mix(in srgb, var(--_status) 10%, transparent);
		color: color-mix(in srgb, var(--_status) 78%, var(--_text));
		font-weight: 600;
		line-height: 1.2;
		white-space: nowrap;
	}

	.xs {
		padding: 0.18rem 0.5rem;
		font-size: 0.66rem;
	}
	.sm {
		padding: 0.25rem 0.6rem;
		font-size: 0.72rem;
	}
	.md {
		padding: 0.35rem 0.75rem;
		font-size: 0.8rem;
	}

	.primary {
		--_status: var(--atlas-color-primary, var(--color-primary, #2f6feb));
	}
	.secondary {
		--_status: var(--atlas-color-secondary, var(--color-secondary, #59636e));
	}
	.info {
		--_status: var(--atlas-color-info, var(--color-info, #0969da));
	}
	.success {
		--_status: var(--atlas-color-success, var(--color-success, #1a7f37));
	}
	.warning {
		--_status: var(--atlas-color-warning, var(--color-warning, #9a6700));
	}
	.danger {
		--_status: var(--atlas-color-danger, var(--color-danger, #d1242f));
	}

	.dot {
		flex: none;
		width: 0.42rem;
		height: 0.42rem;
		border-radius: 999px;
		background: currentColor;
	}
</style>
