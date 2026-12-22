<!--
	A surface with an optional header: `<Card title="Rack A" description="42U">…</Card>`.
	`prefix` renders before the header, `header` beside the title (actions, badges). With
	`onclick` or `href` the whole card is interactive.
-->
<script lang="ts" module>
	import type { Snippet } from 'svelte';

	export type CardSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl' | 'xxl';
	export type CardVariant = 'default' | 'primary' | 'secondary' | 'info' | 'danger' | 'success' | 'warning';

	export type CardProps = {
		topTitle?: string;
		title?: string | Snippet;
		description?: string | Snippet;
		prefix?: Snippet;
		header?: Snippet;
		children?: Snippet;
		size?: CardSize;
		variant?: CardVariant;
		/** Any CSS colour; tints the card like a variant (and wins over `variant`). */
		color?: string;
		/** Full height. */
		fit?: boolean;
		href?: string;
		class?: string;
		style?: string;
		id?: string;
		headerStyle?: string;
		cardElement?: HTMLElement;
		onclick?: (event: MouseEvent) => unknown;
		onHeaderClick?: (event: MouseEvent) => void;
		onkeydown?: (event: KeyboardEvent) => unknown;
	};
</script>

<script lang="ts">
	import { classes, styleWith } from './css.js';

	let {
		topTitle,
		title,
		description,
		prefix,
		header,
		children,
		size = 'md',
		variant,
		color,
		fit = false,
		href,
		class: className,
		style,
		id,
		headerStyle,
		cardElement = $bindable(),
		onclick,
		onHeaderClick,
		onkeydown
	}: CardProps = $props();

	const interactive = $derived(Boolean(href || onclick));
	const accent = $derived(
		color ??
			(variant && variant !== 'default'
				? `var(--atlas-color-${variant}, var(--color-${variant}))`
				: undefined)
	);

	function keydown(event: KeyboardEvent) {
		onkeydown?.(event);
		if (href || !onclick || event.defaultPrevented || event.target !== event.currentTarget) return;
		if (event.key === 'Enter' || event.key === ' ') {
			event.preventDefault();
			(event.currentTarget as HTMLElement).click();
		}
	}
</script>

<svelte:element
	this={href ? 'a' : 'div'}
	bind:this={cardElement}
	{id}
	{href}
	role={href ? undefined : onclick ? 'button' : undefined}
	tabindex={!href && onclick ? 0 : undefined}
	class={classes('atlas-card', size, accent && 'tinted', interactive && 'interactive', fit && 'fit', className)}
	style={styleWith(style, { '--_accent': accent })}
	onclick={onclick as never}
	onkeydown={keydown}
>
	{@render prefix?.()}
	{#if topTitle || title || description || header}
		<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
		<div
			class="card-header"
			class:clickable={Boolean(onHeaderClick)}
			style={headerStyle}
			onclick={onHeaderClick}
		>
			<div class="card-heading">
				{#if topTitle}<span class="top-title">{topTitle}</span>{/if}
				{#if title}
					<span class="title">
						{#if typeof title === 'string'}{title}{:else}{@render title()}{/if}
					</span>
				{/if}
				{#if description}
					<span class="description">
						{#if typeof description === 'string'}{description}{:else}{@render description()}{/if}
					</span>
				{/if}
			</div>
			{@render header?.()}
		</div>
	{/if}
	{@render children?.()}
</svelte:element>

<style>
	.atlas-card {
		--_bg: var(--atlas-color-surface-raised, var(--color-background-secondary, #f6f8fa));
		--_border: var(--atlas-color-border, var(--color-border-primary, #d1d9e0));
		display: block;
		position: relative;
		box-sizing: border-box;
		padding: var(--card-padding, 1.5rem);
		border: var(--border, 1px solid var(--_border));
		border-radius: var(--card-border-radius, var(--atlas-radius-lg, 0.75rem));
		/* what a sticky table header inside paints behind itself */
		--card-bg: var(--_bg);
		background: var(--bg, color-mix(in srgb, var(--_bg) 96%, transparent));
		color: var(--text, var(--atlas-color-text, var(--color-text-primary, #1f2328)));
		text-decoration: none;
		transition:
			border-color 0.2s ease,
			transform 0.15s ease,
			box-shadow 0.2s ease;
	}

	.atlas-card.tinted {
		--_bg: color-mix(in srgb, var(--_accent) 18%, var(--atlas-color-surface, var(--color-background-primary, #fff)));
		--_border: color-mix(in srgb, var(--_accent) 70%, transparent);
	}

	.xs {
		padding: var(--card-padding, 0.625rem);
		border-radius: var(--card-border-radius, var(--atlas-radius-sm, 0.375rem));
	}
	.sm {
		padding: var(--card-padding, 0.875rem);
		border-radius: var(--card-border-radius, var(--atlas-radius-md, 0.5rem));
	}
	.lg {
		padding: var(--card-padding, 1.75rem);
		border-radius: var(--card-border-radius, 1rem);
	}
	.xl {
		padding: var(--card-padding, 2rem);
		border-radius: var(--card-border-radius, 1rem);
	}
	.xxl {
		padding: var(--card-padding, 2.25rem);
		border-radius: var(--card-border-radius, 1.5rem);
	}

	.fit {
		height: 100%;
	}

	.interactive {
		cursor: pointer;
	}

	.interactive:hover {
		transform: translateY(-2px);
		border-color: var(--card-hover-border-color, var(--_accent, var(--atlas-color-text-muted, var(--color-text-secondary, #59636e))));
	}

	.interactive:focus-visible {
		outline: 2px solid var(--atlas-color-primary, var(--color-primary, #2f6feb));
		outline-offset: 2px;
	}

	.card-header {
		display: flex;
		align-items: flex-start;
		justify-content: space-between;
		gap: 0.75rem;
		user-select: none;
	}

	.card-header:not(:last-child) {
		margin-bottom: var(--card-header-gap, 1rem);
	}

	.card-header.clickable {
		cursor: pointer;
	}

	.card-heading {
		display: flex;
		flex-direction: column;
		gap: 0.2rem;
		min-width: 0;
		overflow-wrap: anywhere;
	}

	.top-title {
		color: var(--atlas-color-text-muted, var(--color-text-secondary, #59636e));
		font-size: 0.7rem;
		font-weight: 600;
		letter-spacing: 0.05em;
		line-height: 1.3;
		text-transform: uppercase;
	}

	.title {
		color: var(--title-color, currentColor);
		font-size: 1rem;
		font-weight: 600;
		line-height: 1.4;
	}

	.description {
		color: var(--atlas-color-text-muted, var(--color-text-secondary, #59636e));
		font-size: 0.825rem;
		line-height: 1.45;
	}

	.xs .top-title {
		font-size: 0.55rem;
	}
	.xs .title {
		font-size: 0.75rem;
	}
	.xs .description {
		font-size: 0.65rem;
	}
	.sm .top-title {
		font-size: 0.625rem;
	}
	.sm .title {
		font-size: 0.85rem;
	}
	.sm .description {
		font-size: 0.75rem;
	}
	.lg .title {
		font-size: 1.15rem;
	}
	.lg .description {
		font-size: 0.9rem;
	}
	.xl .title {
		font-size: 1.3rem;
	}
	.xl .description {
		font-size: 1rem;
	}
	.xxl .title {
		font-size: 1.5rem;
	}
	.xxl .description {
		font-size: 1.1rem;
	}
</style>
