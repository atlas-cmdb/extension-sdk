<!--
	A button that opens a menu:

	<Dropdown icon="sliders" size="sm" aria-label="Tools">
		{#snippet menu()}<Button transparent onclick={…}>…</Button><hr /><Button transparent>…</Button>{/snippet}
	</Dropdown>

	The menu shows in the top layer (popover), next to the button and inside the viewport. It
	closes on a click inside (unless `hideOnClick={false}`), a click outside, Escape, or when the
	button scrolls out of view. `button_children` replaces the button's icon; any other prop goes
	to the button (variant, pill, round, disabled, aria-label…). `--width` sets the menu's
	minimum width.
-->
<script lang="ts" module>
	import type { Snippet } from 'svelte';
	import type { ButtonProps } from './Button.svelte';
	import type { IconName } from './Icon.svelte';

	export type DropdownProps = Omit<ButtonProps, 'children' | 'style'> & {
		show?: boolean;
		alignHorizontal?: 'left' | 'center' | 'right';
		alignVertical?: 'top' | 'center' | 'bottom';
		/** The button's icon: a name, `true` for "three dots" or `false` for none. */
		icon?: boolean | IconName;
		/** Close when something in the menu is clicked (default true). */
		hideOnClick?: boolean;
		/** Gap between button and menu, px. */
		spacing?: number;
		/** Style of the wrapper. */
		style?: string;
		/** Style of the button. */
		styleButton?: string;
		menu?: Snippet;
		children?: Snippet;
		button_children?: Snippet<[{ show: boolean }]>;
		class?: string;
	};
</script>

<script lang="ts">
	import { tick } from 'svelte';
	import Button from './Button.svelte';
	import Icon from './Icon.svelte';
	import { classes } from './css.js';
	import { placeFloating, placeOver, toRect } from './position.js';

	// svelte-ignore custom_element_props_identifier
	let {
		show = $bindable(false),
		alignHorizontal = 'left',
		alignVertical = 'bottom',
		icon = true,
		hideOnClick = true,
		spacing = 4,
		variant = 'default',
		style,
		styleButton,
		menu,
		children,
		button_children,
		class: className,
		...buttonProps
	}: DropdownProps = $props();

	const id = $props.id();
	let root = $state<HTMLElement>();
	let panel = $state<HTMLElement>();
	let visible = $state(false);
	let hideTimer: ReturnType<typeof setTimeout> | undefined;

	const viewOf = () => root?.ownerDocument.defaultView ?? window;
	const popoverOpen = () => Boolean(panel && typeof panel.showPopover === 'function' && panel.matches(':popover-open'));

	function place() {
		if (!root || !panel || !show) return;
		const view = viewOf();
		const anchor = root.getBoundingClientRect();
		const viewport = { width: view.innerWidth, height: view.innerHeight };
		if (anchor.bottom < 0 || anchor.top > viewport.height || anchor.right < 0 || anchor.left > viewport.width) {
			show = false;
			return;
		}
		// measure at natural size
		panel.style.maxHeight = '';
		panel.style.maxWidth = '';
		const box = panel.getBoundingClientRect();
		const align = alignHorizontal === 'left' ? 'start' : alignHorizontal === 'right' ? 'end' : 'center';
		const size = { width: box.width, height: box.height };
		const placement =
			alignVertical === 'center'
				? placeOver(toRect(anchor), size, viewport, { align })
				: placeFloating(toRect(anchor), size, viewport, {
						side: alignVertical === 'top' ? 'top' : 'bottom',
						align,
						gap: spacing,
						padding: 8
					});
		panel.style.left = `${placement.left}px`;
		panel.style.top = `${placement.top}px`;
		if (placement.maxHeight) panel.style.maxHeight = `${placement.maxHeight}px`;
		if (placement.maxWidth) panel.style.maxWidth = `${placement.maxWidth}px`;
	}

	$effect(() => {
		if (!panel) return;
		if (show) {
			clearTimeout(hideTimer);
			if (typeof panel.showPopover === 'function' && !popoverOpen()) panel.showPopover();
			void tick().then(() => {
				place();
				requestAnimationFrame(() => (visible = show));
			});
		} else {
			visible = false;
			hideTimer = setTimeout(() => {
				if (!show && popoverOpen()) panel?.hidePopover();
			}, 180);
		}
	});

	// While open: follow scrolling and resizing; close on outside pointer and Escape.
	$effect(() => {
		if (!show || !root) return;
		const view = viewOf();
		const doc = root.ownerDocument;
		let frame = 0;
		const schedule = () => {
			if (frame) return;
			frame = view.requestAnimationFrame(() => {
				frame = 0;
				place();
			});
		};
		const outside = (event: PointerEvent) => {
			if (root && event.target instanceof Node && !root.contains(event.target)) show = false;
		};
		const keydown = (event: KeyboardEvent) => {
			if (event.key !== 'Escape') return;
			show = false;
			root?.querySelector<HTMLElement>('.dropdown-toggle')?.focus();
		};
		const observer = new ResizeObserver(schedule);
		observer.observe(root);
		if (panel) observer.observe(panel);
		view.addEventListener('scroll', schedule, true);
		view.addEventListener('resize', schedule);
		doc.addEventListener('pointerdown', outside, true);
		doc.addEventListener('keydown', keydown);
		return () => {
			if (frame) view.cancelAnimationFrame(frame);
			observer.disconnect();
			view.removeEventListener('scroll', schedule, true);
			view.removeEventListener('resize', schedule);
			doc.removeEventListener('pointerdown', outside, true);
			doc.removeEventListener('keydown', keydown);
		};
	});

	$effect(() => () => clearTimeout(hideTimer));

	function toggle(event: MouseEvent) {
		// a dropdown can sit inside a clickable card or link: keep the click to ourselves
		event.stopPropagation();
		event.preventDefault();
		show = !show;
	}

	function menuClick(event: MouseEvent) {
		const target = event.target instanceof Element ? event.target : null;
		const link = target?.closest('a[href]');
		// links bubble on, so the host's router can handle them
		if (!link) event.stopPropagation();
		if (!target?.closest('a[href], button, input, select, textarea, label')) event.preventDefault();
		if (hideOnClick) show = false;
	}
</script>

<div class={classes('dropdown', className)} class:show bind:this={root} {style}>
	<Button
		{variant}
		{...buttonProps}
		class="dropdown-toggle"
		style={styleButton}
		aria-expanded={show}
		aria-controls={id}
		onclick={toggle}
	>
		{#if button_children}
			{@render button_children({ show })}
		{:else if icon !== false}
			<Icon icon={icon === true ? 'three-dots-vertical' : icon} />
		{/if}
	</Button>
	<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
	<div
		{id}
		bind:this={panel}
		class="dropdown-menu"
		class:open={visible}
		popover="manual"
		onclick={menuClick}
	>
		<div class="menu-content">
			{#if menu}{@render menu()}{:else}{@render children?.()}{/if}
		</div>
	</div>
</div>

<style>
	.dropdown {
		position: relative;
		display: inline-flex;
	}

	.dropdown-menu {
		position: fixed;
		inset: auto;
		box-sizing: border-box;
		min-width: var(--width, auto);
		max-width: calc(100vw - 24px);
		margin: 0;
		padding: var(--atlas-space-sm, 0.5rem);
		overflow: hidden;
		border: 1px solid var(--atlas-color-border, var(--color-border-primary, #d1d9e0));
		border-radius: var(--atlas-radius-md, 0.5rem);
		background: var(--atlas-color-surface-raised, var(--color-background-secondary, #f6f8fa));
		color: var(--atlas-color-text, var(--color-text-primary, #1f2328));
		box-shadow: 0 3px 6px rgb(0 0 0 / 0.15);
		opacity: 0;
		transform: translateY(-6px);
		pointer-events: none;
		transition:
			opacity 0.18s ease,
			transform 0.18s ease;
		z-index: 1000;
	}

	.dropdown-menu:not(:popover-open):not(.open) {
		display: none;
	}

	.dropdown-menu.open {
		opacity: 1;
		transform: none;
		pointer-events: auto;
	}

	.menu-content {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		max-height: inherit;
		overflow-y: auto;
	}

	.menu-content :global(hr) {
		width: 100%;
		margin: 0.5rem 0;
		border: 0;
		border-top: 1px solid var(--atlas-color-border, var(--color-border-primary, #d1d9e0));
	}

	.menu-content :global(form) {
		width: 100%;
	}

	.menu-content :global(button),
	.menu-content :global(a.atlas-button) {
		display: flex;
		width: 100%;
		justify-content: flex-start;
		text-align: left;
	}

	@media (prefers-reduced-motion: reduce) {
		.dropdown-menu {
			transition: none;
		}
	}
</style>
