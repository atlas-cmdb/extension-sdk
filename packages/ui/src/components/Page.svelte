<!--
	A page header (title, description, actions) above the content:

	<Page title="Datacenters" description="Rooms, racks and equipment.">
		{#snippet suffix()}<Button variant="primary">Add</Button>{/snippet}
		…
	</Page>

	For extension pages with `layout: 'fullscreen'`. A normal extension page already gets a header
	from Atlas: the manifest's `title` and `description`, changed with `atlas.page.setTitle()` and
	`setDescription()`, with buttons appended to `atlas.page.actionsSlot()` (atlasApi 1.4).
-->
<script lang="ts" module>
	import type { Snippet } from 'svelte';

	export type PageProps = {
		title?: string | Snippet | null;
		description?: string | Snippet;
		show_title?: boolean;
		/** Before the title, e.g. an icon or a back link. */
		prefix?: Snippet;
		/** Actions on the right of the header. */
		suffix?: Snippet;
		/** Fill the parent's height (the content scrolls). */
		fit?: boolean;
		class?: string;
		style?: string;
		children?: Snippet;
	};
</script>

<script lang="ts">
	let {
		title,
		description,
		show_title = true,
		prefix,
		suffix,
		fit = false,
		class: className,
		style,
		children
	}: PageProps = $props();

	const hasHeader = $derived(Boolean((show_title && title) || description || prefix || suffix));
</script>

<div class={['atlas-page', fit && 'fit', className]} {style}>
	{#if hasHeader}
		<header class="page-header">
			{@render prefix?.()}
			<div class="page-heading">
				{#if show_title && title}
					{#if typeof title === 'string'}<h1 class="page-title">{title}</h1>{:else}<div class="page-title">{@render title()}</div>{/if}
				{/if}
				{#if description}
					{#if typeof description === 'string'}<p class="page-description">{description}</p>{:else}<div class="page-description">{@render description()}</div>{/if}
				{/if}
			</div>
			{#if suffix}<div class="page-actions">{@render suffix()}</div>{/if}
		</header>
	{/if}
	<div class="page-content">{@render children?.()}</div>
</div>

<style>
	.atlas-page {
		display: flex;
		flex-direction: column;
		min-width: 0;
		color: var(--atlas-color-text, var(--color-text-primary, #1f2328));
	}

	.atlas-page.fit {
		height: 100%;
		min-height: 0;
	}

	.fit .page-content {
		flex: 1;
		min-height: 0;
		overflow: auto;
	}

	.page-header {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.75rem 1rem;
		padding: var(--atlas-space-md, 1rem);
		border-bottom: 1px solid var(--atlas-color-border, var(--color-border-primary, #d1d9e0));
	}

	.page-heading {
		flex: 1 1 16rem;
		min-width: 0;
	}

	.page-title {
		margin: 0;
		font-size: 1.5rem;
		font-weight: 600;
		line-height: 1.25;
	}

	.page-description {
		margin: 0.2rem 0 0;
		color: var(--atlas-color-text-muted, var(--color-text-secondary, #59636e));
		font-size: 0.9rem;
	}

	.page-actions {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.5rem;
		margin-left: auto;
	}

	.page-content {
		padding-block: var(--atlas-space-md, 1rem);
	}
</style>
