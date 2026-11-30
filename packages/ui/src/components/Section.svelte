<!--
	A page section with an optional header (title, description, prefix and suffix snippets), which
	can collapse.

	<Section title="Racks" description="In this room">
		{#snippet headerSuffix()}<Button size="sm">Add</Button>{/snippet}
		…
	</Section>
-->
<script lang="ts" module>
	import type { Snippet } from 'svelte';

	export type SectionProps = {
		title?: string | Snippet;
		description?: string | Snippet;
		headerPrefix?: Snippet;
		headerSuffix?: Snippet<[{ show: boolean }]>;
		/** The header toggles the content. */
		collapsible?: boolean;
		/** Whether a collapsible section is open. */
		show?: boolean;
		/** Side padding (default true). */
		padding?: boolean;
		/** Full height; a number is a fraction of the parent's height. */
		fit?: boolean | number;
		/** Caps the width per breakpoint and centres it. */
		breakpoints?: boolean;
		type?: 'section' | 'div' | 'article' | 'aside';
		id?: string | null;
		class?: string;
		style?: string | null;
		children?: Snippet;
	};
</script>

<script lang="ts">
	import Icon from './Icon.svelte';
	import { classes, styleWith } from './css.js';

	let {
		title,
		description,
		headerPrefix,
		headerSuffix,
		collapsible = false,
		show = $bindable(true),
		padding = true,
		fit = false,
		breakpoints = false,
		type = 'section',
		id,
		class: className,
		style,
		children
	}: SectionProps = $props();

	const uid = $props.id();
	const hasHeader = $derived(Boolean(title || description || headerPrefix || headerSuffix));
</script>

{#snippet heading()}
	<div class="section-header-info">
		{@render headerPrefix?.()}
		<div class="section-heading">
			{#if title}
				{#if typeof title === 'string'}
					<h2 class="section-title">{title}</h2>
				{:else}
					<div class="section-title">{@render title()}</div>
				{/if}
			{/if}
			{#if description}
				{#if typeof description === 'string'}
					<p class="section-description">{description}</p>
				{:else}
					<div class="section-description">{@render description()}</div>
				{/if}
			{/if}
		</div>
	</div>
	{#if headerSuffix || collapsible}
		<div class="section-header-suffix">
			{@render headerSuffix?.({ show })}
			{#if collapsible}<Icon icon="chevron-left" rotation={show ? '-90deg' : '0deg'} />{/if}
		</div>
	{/if}
{/snippet}

<svelte:element
	this={type}
	{id}
	class={classes('atlas-section', padding && 'padding', fit !== false && 'fit', breakpoints && 'breakpoints', className)}
	style={styleWith(style, { height: typeof fit === 'number' ? `${fit * 100}%` : undefined })}
>
	{#if hasHeader}
		{#if collapsible}
			<button
				type="button"
				class="section-header collapsible"
				aria-expanded={show}
				aria-controls="{uid}-content"
				onclick={() => (show = !show)}
			>
				{@render heading()}
			</button>
		{:else}
			<div class="section-header">{@render heading()}</div>
		{/if}
	{/if}

	{#if collapsible}
		<div id="{uid}-content" class="section-collapse" class:open={show}>
			<div class="section-collapse-inner" inert={!show}>{@render children?.()}</div>
		</div>
	{:else}
		{@render children?.()}
	{/if}
</svelte:element>

<style>
	.atlas-section {
		display: block;
	}

	.atlas-section:not(:last-child) {
		margin-bottom: var(--section-gap, var(--atlas-space-lg, 1.5rem));
	}

	.padding {
		padding-inline: 0.5rem;
	}

	@media (min-width: 768px) {
		.padding {
			padding-inline: var(--atlas-space-md, 1rem);
		}
	}

	.fit {
		height: 100%;
	}

	.breakpoints {
		width: 100%;
		margin-inline: auto;
	}
	@media (min-width: 576px) {
		.breakpoints {
			max-width: 540px;
		}
	}
	@media (min-width: 768px) {
		.breakpoints {
			max-width: 720px;
		}
	}
	@media (min-width: 992px) {
		.breakpoints {
			max-width: 960px;
		}
	}
	@media (min-width: 1200px) {
		.breakpoints {
			max-width: 1140px;
		}
	}
	@media (min-width: 1400px) {
		.breakpoints {
			max-width: 1320px;
		}
	}

	.section-header {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 0.5rem 1rem;
		width: 100%;
		margin: 0 0 1rem;
		padding: 0;
		border: 0;
		background: none;
		color: inherit;
		font: inherit;
		text-align: left;
	}

	.section-header.collapsible {
		margin-bottom: 0;
		cursor: pointer;
		user-select: none;
	}

	.section-header.collapsible:focus-visible {
		outline: 2px solid var(--atlas-color-primary, var(--color-primary, #2f6feb));
		outline-offset: 4px;
		border-radius: 0.35rem;
	}

	.section-header-info {
		display: flex;
		flex: 1 1 16rem;
		align-items: center;
		min-width: 0;
	}

	.section-heading {
		min-width: 0;
	}

	.section-title {
		margin: 0;
		color: var(--atlas-color-text, var(--color-text-primary, #1f2328));
		font-size: 1rem;
		font-weight: 600;
		line-height: 1.25;
	}

	.section-description {
		margin: 0.15rem 0 0;
		color: var(--atlas-color-text-muted, var(--color-text-secondary, #59636e));
		font-size: 0.85rem;
		line-height: 1.35;
	}

	.section-header-suffix {
		display: inline-flex;
		flex: none;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.5rem;
		min-width: 0;
		max-width: 100%;
		margin-left: auto;
	}

	@media (max-width: 767px) {
		.section-header-suffix {
			flex: 1 1 100%;
		}
	}

	.section-collapse {
		display: grid;
		grid-template-rows: 0fr;
		overflow: hidden;
		transition:
			grid-template-rows 0.3s cubic-bezier(0.22, 1, 0.36, 1),
			padding-top 0.3s cubic-bezier(0.22, 1, 0.36, 1);
	}

	.section-collapse.open {
		grid-template-rows: 1fr;
		padding-top: 1rem;
		overflow: visible;
	}

	.section-collapse-inner {
		min-width: 0;
		min-height: 0;
		overflow: hidden;
		opacity: 0;
		transition: opacity 0.2s ease;
	}

	.section-collapse.open .section-collapse-inner {
		overflow: visible;
		opacity: 1;
	}
</style>
