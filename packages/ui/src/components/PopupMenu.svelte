<!--
	A menu of actions at a point, e.g. a context menu:

	<PopupMenu open x={event.clientX} y={event.clientY} label="Rack A" items={[
		{ id: 'open', label: 'Open', icon: 'box-arrow-up-right', onselect: () => … },
		{ id: 'remove', label: 'Remove', icon: 'trash', danger: true, group: 'danger', onselect: … }
	]} onclose={() => (menu = null)} />

	It opens with focus on the first item. Up/Down/Home/End and a letter move, Enter or Space runs
	an item, Escape and Tab close it and focus returns to where it was. A click outside, scrolling,
	resizing or leaving the window closes it. It shows in the top layer and stays in the viewport.
-->
<script lang="ts" module>
	import type { IconName } from './Icon.svelte';

	export interface PopupMenuItem {
		id: string;
		label: string;
		icon?: IconName;
		/** A link: following it closes the menu. */
		href?: string;
		/** Runs after the menu has closed. */
		onselect?: () => void;
		disabled?: boolean;
		/** Destructive: shown in the danger colour. */
		danger?: boolean;
		/** An item whose group differs from the one before starts after a separator. */
		group?: string;
	}
</script>

<script lang="ts">
	import { tick } from 'svelte';
	import Icon from './Icon.svelte';
	import { findByInitial, stepEnabled } from './menu.js';
	import { placeAtPoint } from './position.js';

	let {
		open = $bindable(false),
		x,
		y,
		label,
		items,
		onclose
	}: {
		open?: boolean;
		/** Viewport coordinates the menu opens at. */
		x: number;
		y: number;
		/** Accessible name of the menu. */
		label: string;
		items: PopupMenuItem[];
		onclose?: () => void;
	} = $props();

	const uid = $props.id();
	let menu = $state<HTMLElement>();
	let active = $state(-1);
	let coords = $state({ left: 0, top: 0 });
	let returnFocus: HTMLElement | null = null;

	const itemElement = (index: number) => menu?.querySelector<HTMLElement>(`[data-index="${index}"]`);

	function focusItem(index: number) {
		active = index;
		if (index >= 0) itemElement(index)?.focus();
	}

	$effect(() => {
		const element = menu;
		if (!open || !element) return;
		const doc = element.ownerDocument;
		const focused = doc.activeElement;
		if (!element.contains(focused)) returnFocus = focused instanceof HTMLElement ? focused : null;
		if (typeof element.showPopover === 'function' && !element.matches(':popover-open')) element.showPopover();
		const view = doc.defaultView ?? window;
		const box = element.getBoundingClientRect();
		coords = placeAtPoint(x, y, { width: box.width, height: box.height }, { width: view.innerWidth, height: view.innerHeight });
		void tick().then(() => focusItem(stepEnabled(items, -1, 1)));
	});

	function close(restoreFocus = true) {
		if (!open) return;
		open = false;
		onclose?.();
		if (restoreFocus) returnFocus?.focus({ preventScroll: true });
	}

	function run(item: PopupMenuItem, event?: Event) {
		if (item.disabled) {
			event?.preventDefault();
			return;
		}
		close();
		item.onselect?.();
	}

	function onkeydown(event: KeyboardEvent) {
		let handled = true;
		switch (event.key) {
			case 'ArrowDown':
				focusItem(stepEnabled(items, active, 1));
				break;
			case 'ArrowUp':
				focusItem(stepEnabled(items, active, -1));
				break;
			case 'Home':
				focusItem(stepEnabled(items, -1, 1));
				break;
			case 'End':
				focusItem(stepEnabled(items, items.length, -1));
				break;
			case 'Escape':
			case 'Tab':
				close();
				break;
			case 'Enter':
			case ' ': {
				const item = items[active];
				if (item?.href && !item.disabled) itemElement(active)?.click();
				else if (item) run(item);
				break;
			}
			default:
				if (event.key.length === 1 && !event.altKey && !event.ctrlKey && !event.metaKey) {
					const found = findByInitial(items, active, event.key);
					if (found >= 0) focusItem(found);
				} else handled = false;
		}
		if (handled) {
			event.preventDefault();
			event.stopPropagation();
		}
	}

	$effect(() => {
		const element = menu;
		if (!open || !element) return;
		const doc = element.ownerDocument;
		const view = doc.defaultView ?? window;
		const outside = (event: Event) => {
			if (!(event.target instanceof Node) || !element.contains(event.target)) close(false);
		};
		const away = () => close(false);
		doc.addEventListener('pointerdown', outside, true);
		view.addEventListener('scroll', outside, true);
		view.addEventListener('resize', away);
		view.addEventListener('blur', away);
		return () => {
			doc.removeEventListener('pointerdown', outside, true);
			view.removeEventListener('scroll', outside, true);
			view.removeEventListener('resize', away);
			view.removeEventListener('blur', away);
		};
	});
</script>

{#if open}
	<div
		bind:this={menu}
		class="atlas-popup-menu"
		popover="manual"
		role="menu"
		tabindex="-1"
		aria-label={label}
		style="left: {coords.left}px; top: {coords.top}px"
		{onkeydown}
		oncontextmenu={(event) => event.preventDefault()}
	>
		{#each items as item, index (item.id)}
			{#if index > 0 && item.group !== items[index - 1]?.group}
				<div class="separator" role="separator"></div>
			{/if}
			{#if item.href && !item.disabled}
				<a
					id="{uid}-{index}"
					data-index={index}
					class="item"
					class:danger={item.danger}
					role="menuitem"
					tabindex="-1"
					href={item.href}
					onclick={(event) => run(item, event)}
					onpointermove={() => (active = index)}
				>
					<span class="icon">{#if item.icon}<Icon icon={item.icon} />{/if}</span>
					<span class="label">{item.label}</span>
				</a>
			{:else}
				<button
					id="{uid}-{index}"
					data-index={index}
					type="button"
					class="item"
					class:danger={item.danger}
					role="menuitem"
					tabindex="-1"
					aria-disabled={item.disabled ? 'true' : undefined}
					onclick={(event) => run(item, event)}
					onpointermove={() => (active = index)}
				>
					<span class="icon">{#if item.icon}<Icon icon={item.icon} />{/if}</span>
					<span class="label">{item.label}</span>
				</button>
			{/if}
		{/each}
	</div>
{/if}

<style>
	.atlas-popup-menu {
		position: fixed;
		inset: auto;
		box-sizing: border-box;
		display: flex;
		flex-direction: column;
		min-width: 12rem;
		max-width: 20rem;
		margin: 0;
		padding: 0.25rem;
		overflow: visible;
		border: 1px solid var(--atlas-color-border, var(--color-border-primary, #d1d9e0));
		border-radius: var(--atlas-radius-md, 0.5rem);
		background: var(--atlas-color-surface, var(--color-background-primary, #fff));
		color: var(--atlas-color-text, var(--color-text-primary, #1f2328));
		box-shadow: 0 6px 24px rgb(0 0 0 / 0.22);
		font-size: 0.8125rem;
		outline: none;
		z-index: 1100;
	}

	.item {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		width: 100%;
		margin: 0;
		padding: 0.375rem 0.5rem;
		border: 0;
		border-radius: var(--atlas-radius-sm, 0.375rem);
		background: transparent;
		color: inherit;
		font: inherit;
		text-align: left;
		text-decoration: none;
		cursor: pointer;
	}

	.item:hover,
	.item:focus {
		outline: none;
		background: var(--atlas-color-surface-sunken, var(--color-background-tertiary, #eef1f4));
	}

	.item:focus-visible {
		box-shadow: inset 0 0 0 2px var(--atlas-color-primary, var(--color-primary, #2f6feb));
	}

	.item[aria-disabled='true'] {
		color: var(--atlas-color-text-muted, var(--color-text-secondary, #59636e));
		cursor: default;
		opacity: 0.6;
	}

	.item.danger {
		color: var(--atlas-color-danger, var(--color-danger, #d1242f));
	}

	.icon {
		display: inline-flex;
		flex-shrink: 0;
		justify-content: center;
		width: 1rem;
		color: var(--atlas-color-text-muted, var(--color-text-secondary, #59636e));
	}

	.danger .icon {
		color: inherit;
	}

	.label {
		flex: 1;
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.separator {
		height: 1px;
		margin: 0.25rem 0.375rem;
		background: var(--atlas-color-border, var(--color-border-primary, #d1d9e0));
	}
</style>
