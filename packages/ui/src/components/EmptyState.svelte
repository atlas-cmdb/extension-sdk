<!--
	What a list or page shows when it has nothing in it: an icon, what is missing, what to do.

	<EmptyState icon="file-earmark-text" title="No contracts yet" description="Add the first one to get reminders.">
		{#snippet actions()}<Button variant="primary" onclick={add}>Add contract</Button>{/snippet}
	</EmptyState>
-->
<script lang="ts" module>
	import type { Snippet } from 'svelte';
	import type { IconName } from './Icon.svelte';

	export type EmptyStateProps = {
		title?: string | Snippet;
		description?: string | Snippet;
		icon?: IconName;
		/** Less height, for inside a small card. */
		compact?: boolean;
		class?: string;
		actions?: Snippet;
	};
</script>

<script lang="ts">
	import Icon from './Icon.svelte';
	import { classes } from './css.js';

	let { title, description, icon = 'inbox', compact = false, class: className, actions }: EmptyStateProps = $props();
</script>

<div class={classes('atlas-empty', compact && 'compact', className)} role="status">
	<div class="empty-icon"><Icon {icon} /></div>
	{#if title}
		<div class="empty-title">{#if typeof title === 'string'}{title}{:else}{@render title()}{/if}</div>
	{/if}
	{#if description}
		<div class="empty-description">
			{#if typeof description === 'string'}{description}{:else}{@render description()}{/if}
		</div>
	{/if}
	{#if actions}<div class="empty-actions">{@render actions()}</div>{/if}
</div>

<style>
	.atlas-empty {
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		box-sizing: border-box;
		min-height: 12rem;
		padding: 2rem 1rem;
		text-align: center;
		white-space: normal;
	}

	.atlas-empty.compact {
		min-height: 7.5rem;
		padding: 1.25rem 1rem;
	}

	.empty-icon {
		margin-bottom: 0.75rem;
		color: var(--atlas-color-text-muted, var(--color-text-secondary, #59636e));
		font-size: 1.5rem;
		line-height: 1;
	}

	.empty-title {
		color: var(--atlas-color-text, var(--color-text-primary, #1f2328));
		font-size: 0.95rem;
		font-weight: 600;
	}

	.empty-description {
		max-width: 34rem;
		margin-top: 0.25rem;
		color: var(--atlas-color-text-muted, var(--color-text-secondary, #59636e));
		font-size: 0.85rem;
		line-height: 1.5;
	}

	.empty-actions {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: center;
		gap: 0.5rem;
		margin-top: 1rem;
	}
</style>
