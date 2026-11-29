<!--
	A tooltip around its children: `<Tooltip text="Zoom in (+)" position="bottom"><Button …/></Tooltip>`.
	`text` can be a snippet. It shows in the top layer (popover), so no ancestor clips it, and stays
	inside the viewport, flipping to the other side when needed. Hidden on narrow screens.
-->
<script lang="ts" module>
	import type { Snippet } from 'svelte';

	export type TooltipPosition = 'top' | 'bottom' | 'left' | 'right';

	export type TooltipProps = {
		text?: string | Snippet;
		position?: TooltipPosition;
		trigger?: 'hover' | 'click' | 'focus';
		/** Milliseconds before it shows. */
		delay?: number;
		/** Font size of the text, e.g. `0.8rem`. */
		textSize?: string;
		style?: string;
		/** The tooltip itself ignores the pointer. */
		disablePointerEvents?: boolean;
		/** Attach to this element instead of wrapping children. */
		target?: HTMLElement;
		/** Keys that do the same, shown as a keycap after the text, e.g. "Ctrl+N". */
		shortcut?: string;
		children?: Snippet;
	};
</script>

<script lang="ts">
	import { tick } from 'svelte';
	import { placeFloating, toRect } from './position.js';
	import { styleWith } from './css.js';

	let {
		text,
		position = 'top',
		trigger = 'hover',
		delay = 0,
		textSize,
		style,
		disablePointerEvents = false,
		target,
		shortcut,
		children
	}: TooltipProps = $props();

	const id = $props.id();
	let wrapper = $state<HTMLElement>();
	let tip = $state<HTMLElement>();
	let open = $state(false);
	let side = $state<TooltipPosition>('top');
	let coords = $state({ left: 0, top: 0 });
	let timer: ReturnType<typeof setTimeout> | undefined;

	const anchor = $derived(target ?? wrapper);

	function place() {
		if (!anchor || !tip) return;
		const box = tip.getBoundingClientRect();
		const view = tip.ownerDocument.defaultView ?? window;
		const placement = placeFloating(
			toRect(anchor.getBoundingClientRect()),
			{ width: box.width, height: box.height },
			{ width: view.innerWidth, height: view.innerHeight },
			{ side: position, align: 'center', gap: 8, padding: 10 }
		);
		side = placement.side;
		coords = { left: placement.left, top: placement.top };
	}

	function show() {
		clearTimeout(timer);
		timer = setTimeout(async () => {
			if (!tip) return;
			if (typeof tip.showPopover === 'function' && !tip.matches(':popover-open')) tip.showPopover();
			open = true;
			await tick();
			place();
		}, delay);
	}

	function hide() {
		clearTimeout(timer);
		open = false;
		if (tip && typeof tip.hidePopover === 'function' && tip.matches(':popover-open')) tip.hidePopover();
	}

	function toggle() {
		if (open) hide();
		else show();
	}

	// A `target` gets the same listeners the wrapper has.
	$effect(() => {
		const element = target;
		if (!element) return;
		const listeners: [string, () => void][] =
			trigger === 'hover'
				? [
						['mouseenter', show],
						['mouseleave', hide],
						['focusin', show],
						['focusout', hide]
					]
				: trigger === 'focus'
					? [
							['focusin', show],
							['focusout', hide]
						]
					: [['click', toggle]];
		for (const [name, listener] of listeners) element.addEventListener(name, listener);
		return () => {
			for (const [name, listener] of listeners) element.removeEventListener(name, listener);
		};
	});

	$effect(() => {
		if (!open) return;
		const view = tip?.ownerDocument.defaultView ?? window;
		const reposition = () => place();
		const escape = (event: KeyboardEvent) => event.key === 'Escape' && hide();
		view.addEventListener('scroll', reposition, true);
		view.addEventListener('resize', reposition);
		view.addEventListener('keydown', escape);
		return () => {
			view.removeEventListener('scroll', reposition, true);
			view.removeEventListener('resize', reposition);
			view.removeEventListener('keydown', escape);
		};
	});

	$effect(() => () => clearTimeout(timer));
</script>

{#if text}
	{#if !target}
		<!-- svelte-ignore a11y_no_static_element_interactions, a11y_click_events_have_key_events -->
		<span
			class="tooltip-container"
			bind:this={wrapper}
			aria-describedby={open ? id : undefined}
			onmouseenter={trigger === 'hover' ? show : undefined}
			onmouseleave={trigger === 'hover' ? hide : undefined}
			onfocusin={trigger !== 'click' ? show : undefined}
			onfocusout={trigger !== 'click' ? hide : undefined}
			onclick={trigger === 'click' ? toggle : undefined}
		>
			{@render children?.()}
		</span>
	{/if}
	<div
		{id}
		bind:this={tip}
		class="atlas-tooltip {side}"
		class:open
		class:passive={disablePointerEvents}
		popover="manual"
		role="tooltip"
		style={styleWith(style, {
			left: `${coords.left}px`,
			top: `${coords.top}px`,
			'--_font-size': textSize
		})}
		onmouseenter={trigger === 'hover' ? show : undefined}
		onmouseleave={trigger === 'hover' ? hide : undefined}
	>
		{#if typeof text === 'string'}{text}{:else}{@render text()}{/if}
		{#if shortcut}<kbd class:spaced={Boolean(text)}>{shortcut}</kbd>{/if}
	</div>
{:else}
	{@render children?.()}
{/if}

<style>
	.tooltip-container {
		display: inline-block;
		vertical-align: middle;
	}

	.atlas-tooltip {
		--_bg: var(--bg, var(--atlas-color-surface-raised, var(--color-background-secondary, #374151)));
		position: fixed;
		inset: auto;
		box-sizing: border-box;
		max-width: min(28rem, calc(100vw - 1.25rem));
		margin: 0;
		padding: var(--atlas-space-xs, 0.25rem) var(--atlas-space-sm, 0.5rem);
		overflow: visible;
		border: var(--border, 1px solid var(--atlas-color-border, var(--color-border-primary, #d1d9e0)));
		border-radius: var(--atlas-radius-md, 0.5rem);
		background: var(--_bg);
		color: var(--text, var(--atlas-color-text, var(--color-text-primary, #1f2328)));
		font-size: var(--_font-size, 0.75rem);
		font-weight: 500;
		line-height: 1.35;
		white-space: normal;
		overflow-wrap: anywhere;
		box-shadow:
			0 10px 15px -3px rgb(0 0 0 / 0.3),
			0 4px 6px -2px rgb(0 0 0 / 0.05);
		opacity: 0;
		transition: opacity 0.12s ease;
		z-index: 9999;
	}

	.atlas-tooltip:not(:popover-open):not(.open) {
		display: none;
	}

	.atlas-tooltip.open {
		opacity: 1;
	}

	.atlas-tooltip.passive {
		pointer-events: none;
	}

	/* arrow */
	.atlas-tooltip::before {
		content: '';
		position: absolute;
		border: 6px solid transparent;
	}
	.atlas-tooltip.top::before {
		top: 100%;
		left: calc(50% - 6px);
		border-top-color: var(--_bg);
	}
	.atlas-tooltip.bottom::before {
		bottom: 100%;
		left: calc(50% - 6px);
		border-bottom-color: var(--_bg);
	}
	.atlas-tooltip.left::before {
		left: 100%;
		top: calc(50% - 6px);
		border-left-color: var(--_bg);
	}
	.atlas-tooltip.right::before {
		right: 100%;
		top: calc(50% - 6px);
		border-right-color: var(--_bg);
	}

	kbd {
		padding: 0.05em 0.35em;
		border-radius: 0.3em;
		background: color-mix(in srgb, currentColor 15%, transparent);
		font: inherit;
		font-size: 0.9em;
		opacity: 0.85;
		white-space: nowrap;
	}
	kbd.spaced {
		margin-left: 0.5em;
	}

	@media (max-width: 575.98px) {
		.atlas-tooltip {
			display: none !important;
		}
	}
</style>
