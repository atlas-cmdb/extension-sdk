<!--
	Tabs: state tabs (`{ value, label, count? }`, with `bind:selected`) or link tabs
	(`{ href, label, exact? }`, active when the location matches).

	<Tabs bind:selected={tab} tabs={[{ value: 'details', label: 'Details' }, { value: 'notes', label: 'Notes', count: 3 }]} />

	Each tab has the `tab` class (and `active` when selected), for styling from outside.
-->
<script lang="ts" module>
	export type NavTabOption = { href: string; label: string; exact?: boolean };
	export type StateTabOption<T = string> = { value: T; label: string; count?: number };
	export type TabOption<T = string> = NavTabOption | StateTabOption<T>;

	export type TabsProps<T = string> = {
		tabs: TabOption<T>[];
		selected?: T;
		onchange?: (value: T) => void;
		/** `pill` (default for state tabs) or `underline` (default for link tabs). */
		variant?: 'pill' | 'underline';
		'aria-label'?: string;
		class?: string | null;
	};

	export function isNavTab<T>(tab: TabOption<T>): tab is NavTabOption {
		return 'href' in tab;
	}
</script>

<script lang="ts" generics="T = string">
	import { classes } from './css.js';

	let {
		tabs,
		selected = $bindable(),
		onchange,
		variant,
		'aria-label': ariaLabel,
		class: className
	}: TabsProps<T> = $props();

	const links = $derived(tabs.length > 0 && isNavTab(tabs[0]!));
	const look = $derived(variant ?? (links ? 'underline' : 'pill'));

	// Link tabs follow the location: the host navigates with the History API, which the
	// Navigation API reports (`currententrychange`); `popstate` covers back/forward elsewhere.
	let location = $state(typeof window === 'undefined' ? '' : window.location.href);
	$effect(() => {
		if (!links) return;
		const update = () => (location = window.location.href);
		const navigation = (window as unknown as { navigation?: EventTarget }).navigation;
		navigation?.addEventListener('currententrychange', update);
		window.addEventListener('popstate', update);
		return () => {
			navigation?.removeEventListener('currententrychange', update);
			window.removeEventListener('popstate', update);
		};
	});

	function linkActive(tab: NavTabOption): boolean {
		if (!location) return false;
		const here = new URL(location);
		const target = new URL(tab.href, here);
		if (target.search) {
			return (
				here.pathname === target.pathname &&
				[...target.searchParams].every(([key, value]) => here.searchParams.get(key) === value)
			);
		}
		return tab.exact ? here.pathname === target.pathname : here.pathname.startsWith(target.pathname);
	}

	function choose(value: T) {
		selected = value;
		onchange?.(value);
	}

	function reveal(event: MouseEvent) {
		(event.currentTarget as HTMLElement).scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
	}
</script>

<div class={classes('atlas-tabs', look === 'underline' && 'underline', className)} role="tablist" aria-label={ariaLabel}>
	{#each tabs as tab, index (isNavTab(tab) ? tab.href : index)}
		{#if isNavTab(tab)}
			{@const active = linkActive(tab)}
			<a class="tab" class:active href={tab.href} role="tab" aria-selected={active} onclick={reveal}>{tab.label}</a>
		{:else}
			{@const active = selected === tab.value}
			<button
				type="button"
				class="tab"
				class:active
				role="tab"
				aria-selected={active}
				onclick={(event) => {
					choose(tab.value);
					reveal(event);
				}}
			>
				{tab.label}{#if tab.count !== undefined}<strong>{tab.count}</strong>{/if}
			</button>
		{/if}
	{/each}
</div>

<style>
	.atlas-tabs {
		display: flex;
		align-items: center;
		gap: 0.1rem;
		padding: 0.15rem;
		border: 1px solid var(--atlas-color-border, var(--color-border-primary, #d1d9e0));
		border-radius: 999px;
		background: var(--atlas-color-surface-sunken, var(--color-background-tertiary, #eef1f4));
		overflow-x: auto;
		overflow-y: hidden;
		scrollbar-width: none;
	}

	.atlas-tabs::-webkit-scrollbar {
		display: none;
	}

	.atlas-tabs.underline {
		gap: 0;
		padding: 0 1.5rem;
		border: 0;
		border-bottom: 1px solid var(--atlas-color-border, var(--color-border-primary, #d1d9e0));
		border-radius: 0;
		background: transparent;
	}

	@media (max-width: 767px) {
		.atlas-tabs.underline {
			padding: 0 1rem;
		}
	}

	.tab {
		display: inline-flex;
		flex-shrink: 0;
		align-items: center;
		gap: 0.35rem;
		min-width: 2.6rem;
		margin: 0;
		padding: 0.35rem 0.65rem;
		border: 0;
		border-radius: 999px;
		background: transparent;
		color: var(--atlas-color-text-muted, var(--color-text-secondary, #59636e));
		font: inherit;
		font-size: 0.82rem;
		font-weight: 500;
		text-decoration: none;
		white-space: nowrap;
		cursor: pointer;
		transition:
			background-color 0.15s ease,
			color 0.15s ease;
	}

	.tab strong {
		color: var(--atlas-color-text-faint, var(--color-text-muted, #818b98));
		font-size: 0.7rem;
		font-weight: 500;
	}

	.tab:not(.active):hover {
		color: var(--atlas-color-text, var(--color-text-primary, #1f2328));
	}

	.tab:focus-visible {
		outline: 2px solid var(--atlas-color-primary, var(--color-primary, #2f6feb));
		outline-offset: 1px;
	}

	.tab.active {
		background: color-mix(
			in srgb,
			var(--atlas-color-text, var(--color-text-primary, #1f2328)) 10%,
			var(--atlas-color-surface-sunken, var(--color-background-tertiary, #eef1f4))
		);
		color: var(--atlas-color-text, var(--color-text-primary, #1f2328));
		font-weight: 600;
		box-shadow:
			inset 0 0 0 1px color-mix(in srgb, var(--atlas-color-text, var(--color-text-primary, #1f2328)) 12%, transparent),
			0 1px 3px color-mix(in srgb, #000 18%, transparent);
	}

	.tab.active strong {
		color: var(--atlas-color-text-muted, var(--color-text-secondary, #59636e));
	}

	.underline .tab {
		margin-bottom: -1px;
		padding: 0.6rem 1rem;
		border-bottom: 2px solid transparent;
		border-radius: 0;
		background: transparent;
		box-shadow: none;
		font-size: 0.875rem;
	}

	.underline .tab.active {
		border-bottom-color: var(--atlas-color-primary, var(--color-primary, #2f6feb));
		background: transparent;
		box-shadow: none;
	}
</style>
