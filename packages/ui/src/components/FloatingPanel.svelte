<!--
	A small tool window the user can drag around:

	<FloatingPanel id="room-size" title="Room size" icon="aspect-ratio" onclose={() => (editing = false)}>
		…controls…
	</FloatingPanel>

	- Drag it by its header; it sticks to edges near them. Double-click the header to send it back
	  to its `corner`.
	- Its place is remembered per `id` (localStorage), as an offset from the nearest corner, so it
	  keeps that corner when the window resizes.
	- Panels avoid each other and the elements marked with `use:floatingPanelObstacle`.
	- The usable area is the viewport minus `--floating-panel-inset` (any `inset` value, default
	  `1rem`), e.g. to keep panels below a toolbar.
-->
<script lang="ts" module>
	import type { Box, PanelCorner } from './floating.js';

	export type FloatingPanelCorner = PanelCorner;

	/** Every open panel's and obstacle's box, so a panel can find a free spot. */
	const boxes = new Map<string, Box>();
	/** Each mounted panel's "go back to your place, avoiding the others", in mount order. */
	const relayouts = new Set<() => void>();
	let relayoutFrame = 0;
	let topLayer = 0;

	function scheduleRelayout() {
		if (typeof requestAnimationFrame === 'undefined' || relayoutFrame) return;
		relayoutFrame = requestAnimationFrame(() => {
			relayoutFrame = 0;
			for (const relayout of relayouts) relayout();
		});
	}

	type Margin = Partial<Record<'top' | 'right' | 'bottom' | 'left', number>>;

	/**
	 * Svelte action: floating panels keep clear of this element while it is mounted (and move
	 * back once it goes). `margin` grows the kept-clear area, e.g. for buttons hanging outside it.
	 *
	 * <aside use:floatingPanelObstacle={{ id: 'details', margin: { left: 56 } }}>…</aside>
	 */
	export function floatingPanelObstacle(node: HTMLElement, options: { id: string; margin?: Margin }) {
		let current = options;
		const key = () => `obstacle:${current.id}`;
		const measure = () => {
			const rect = node.getBoundingClientRect();
			const m = current.margin ?? {};
			const next: Box = {
				left: rect.left - (m.left ?? 0),
				top: rect.top - (m.top ?? 0),
				width: rect.width + (m.left ?? 0) + (m.right ?? 0),
				height: rect.height + (m.top ?? 0) + (m.bottom ?? 0)
			};
			const previous = boxes.get(key());
			boxes.set(key(), next);
			const moved =
				!previous ||
				Math.abs(previous.left - next.left) > 1 ||
				Math.abs(previous.top - next.top) > 1 ||
				Math.abs(previous.width - next.width) > 1 ||
				Math.abs(previous.height - next.height) > 1;
			if (moved) scheduleRelayout();
		};
		const observer = new ResizeObserver(measure);
		observer.observe(node);
		// enter transitions move it without resizing it: measure again once settled
		const settle = setTimeout(measure, 600);
		node.addEventListener('transitionend', measure);
		node.addEventListener('animationend', measure);
		return {
			update(next: { id: string; margin?: Margin }) {
				boxes.delete(key());
				current = next;
				measure();
			},
			destroy() {
				observer.disconnect();
				clearTimeout(settle);
				node.removeEventListener('transitionend', measure);
				node.removeEventListener('animationend', measure);
				boxes.delete(key());
				scheduleRelayout();
			}
		};
	}
</script>

<script lang="ts">
	import type { Snippet } from 'svelte';
	import Button from './Button.svelte';
	import Icon, { type IconName } from './Icon.svelte';
	import { classes } from './css.js';
	import {
		anchorOf,
		clampToArea,
		cornerAnchor,
		findFreeSpot,
		pointOf,
		snapAnchor,
		type Area,
		type PanelAnchor,
		type Point,
		type Size
	} from './floating.js';

	type Props = {
		/** Unique per panel: keys its remembered place and its spot among open panels. */
		id: string;
		title?: string;
		icon?: IconName;
		/** Where it goes before the user has moved it. */
		corner?: FloatingPanelCorner;
		width?: string;
		/** Shows the close (✕) button. */
		onclose?: () => void;
		closeLabel?: string;
		class?: string;
		children: Snippet;
	};

	let {
		id,
		title,
		icon,
		corner = 'top-left',
		width = '240px',
		onclose,
		closeLabel = 'Close',
		class: className,
		children
	}: Props = $props();

	const GAP = 8;
	const SNAP = 16;
	const STORAGE_PREFIX = 'floating-panel:';

	let panel = $state<HTMLElement>();
	let bounds = $state<HTMLElement>();
	let point = $state<Point | null>(null);
	/** Viewport position of the panel's containing block (a transformed ancestor moves it). */
	let origin = $state({ x: 0, y: 0 });
	let layer = $state(++topLayer);
	let dragging = $state(false);
	let anchor: PanelAnchor | null = null;
	let grab: { dx: number; dy: number } | null = null;

	function readArea(): Area {
		const rect = bounds!.getBoundingClientRect();
		const style = getComputedStyle(bounds!);
		origin = { x: rect.left - (parseFloat(style.left) || 0), y: rect.top - (parseFloat(style.top) || 0) };
		return { left: rect.left, top: rect.top, right: rect.right, bottom: rect.bottom };
	}

	function sizeOf(): Size {
		const rect = panel!.getBoundingClientRect();
		return { width: rect.width, height: rect.height };
	}

	function stored(): PanelAnchor | null {
		try {
			const value = JSON.parse(localStorage.getItem(STORAGE_PREFIX + id) ?? 'null');
			return value && (value.h === 'left' || value.h === 'right') && (value.v === 'top' || value.v === 'bottom')
				? value
				: null;
		} catch {
			return null;
		}
	}

	function remember(value: PanelAnchor | null) {
		try {
			if (value) localStorage.setItem(STORAGE_PREFIX + id, JSON.stringify(value));
			else localStorage.removeItem(STORAGE_PREFIX + id);
		} catch {
			// no storage (private mode): the place lasts for this session
		}
	}

	function others(): Box[] {
		return [...boxes].filter(([key]) => key !== id).map(([, box]) => box);
	}

	function moveTo(next: Point, size: Size, area: Area) {
		point = next;
		anchor = anchorOf(next, size, area);
		boxes.set(id, { ...next, ...size });
	}

	/** To the remembered (or default) place; `avoid` steps aside for other panels. */
	function place(avoid: boolean, from: PanelAnchor | null = anchor) {
		if (!panel || !bounds) return;
		const area = readArea();
		const size = sizeOf();
		let next = pointOf(from ?? stored() ?? cornerAnchor(corner), size, area);
		if (avoid) next = findFreeSpot(next, size, area, others(), GAP);
		moveTo(next, size, area);
	}

	/** Back to its own place (where the user left it, else its corner), avoiding the others. */
	function relayout() {
		if (dragging) return;
		place(true, stored() ?? cornerAnchor(corner));
	}

	$effect(() => {
		if (!panel || !bounds) return;
		place(true, stored() ?? cornerAnchor(corner));
		relayouts.add(relayout);
		let last = sizeOf();
		const observer = new ResizeObserver(() => {
			const size = sizeOf();
			if (Math.abs(size.width - last.width) < 1 && Math.abs(size.height - last.height) < 1) return;
			last = size;
			place(false);
		});
		observer.observe(panel);
		const onresize = () => place(false);
		window.addEventListener('resize', onresize);
		return () => {
			observer.disconnect();
			window.removeEventListener('resize', onresize);
			relayouts.delete(relayout);
			boxes.delete(id);
			scheduleRelayout();
		};
	});

	function bringToFront() {
		if (layer !== topLayer) layer = ++topLayer;
	}

	function onpointerdown(event: PointerEvent) {
		if (event.button !== 0 || !panel || !bounds) return;
		if ((event.target as Element).closest('button, a, input, select, textarea, label')) return;
		const rect = panel.getBoundingClientRect();
		grab = { dx: event.clientX - rect.left, dy: event.clientY - rect.top };
		dragging = true;
		(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
		event.preventDefault();
	}

	function onpointermove(event: PointerEvent) {
		if (!grab || !panel || !bounds) return;
		const area = readArea();
		const size = sizeOf();
		const raw = clampToArea({ left: event.clientX - grab.dx, top: event.clientY - grab.dy }, size, area);
		const snapped = snapAnchor(anchorOf(raw, size, area), SNAP);
		moveTo(pointOf(snapped, size, area), size, area);
	}

	function onpointerup() {
		if (!grab || !panel || !bounds) return;
		grab = null;
		dragging = false;
		const area = readArea();
		const size = sizeOf();
		moveTo(findFreeSpot(point ?? { left: area.left, top: area.top }, size, area, others(), GAP), size, area);
		remember(anchor);
	}

	function reset() {
		remember(null);
		place(true, cornerAnchor(corner));
	}
</script>

<div class="floating-panel-bounds" bind:this={bounds} aria-hidden="true"></div>

<section
	bind:this={panel}
	class={classes('floating-panel', className)}
	class:dragging
	class:placed={point !== null}
	style:left={point ? `${point.left - origin.x}px` : '0px'}
	style:top={point ? `${point.top - origin.y}px` : '0px'}
	style:width
	style:z-index="calc(var(--floating-panel-z, 25) + {layer})"
	aria-label={title}
	onpointerdowncapture={bringToFront}
>
	<!-- svelte-ignore a11y_no_static_element_interactions -->
	<header
		class="floating-panel-header"
		{onpointerdown}
		{onpointermove}
		{onpointerup}
		onpointercancel={onpointerup}
		ondblclick={reset}
	>
		<span class="floating-panel-grip" aria-hidden="true"><Icon icon="grip-vertical" /></span>
		{#if icon}<Icon {icon} />{/if}
		{#if title}<strong class="floating-panel-title">{title}</strong>{/if}
		{#if onclose}
			<Button size="xs" transparent round aria-label={closeLabel} title={closeLabel} onclick={onclose}>
				<Icon icon="x-lg" />
			</Button>
		{/if}
	</header>
	<div class="floating-panel-body">
		{@render children()}
	</div>
</section>

<style>
	.floating-panel-bounds {
		position: fixed;
		inset: var(--floating-panel-inset, 1rem);
		visibility: hidden;
		pointer-events: none;
	}

	.floating-panel {
		position: fixed;
		box-sizing: border-box;
		display: flex;
		flex-direction: column;
		max-height: calc(100dvh - 2rem);
		overflow: hidden;
		border: 1px solid var(--atlas-color-border, var(--color-border-primary, #d1d9e0));
		border-radius: 0.85rem;
		background: var(--atlas-color-surface, var(--color-background-primary, #fff));
		color: var(--atlas-color-text, var(--color-text-primary, #1f2328));
		box-shadow: 0 7px 22px rgb(35 62 94 / 0.15);
		visibility: hidden;
	}

	.floating-panel.placed {
		visibility: visible;
	}

	.floating-panel.dragging {
		box-shadow: 0 14px 34px rgb(35 62 94 / 0.28);
		user-select: none;
	}

	.floating-panel-header {
		display: flex;
		align-items: center;
		gap: 0.4rem;
		min-height: 2.1rem;
		padding: 0.25rem 0.35rem 0.25rem 0.5rem;
		border-bottom: 1px solid var(--atlas-color-border, var(--color-border-primary, #d1d9e0));
		cursor: grab;
		touch-action: none;
		user-select: none;
	}

	.dragging .floating-panel-header {
		cursor: grabbing;
	}

	.floating-panel-grip {
		color: var(--atlas-color-text-faint, var(--color-text-muted, #818b98));
		font-size: 0.8rem;
	}

	.floating-panel-title {
		flex: 1;
		min-width: 0;
		overflow: hidden;
		font-size: 0.85rem;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.floating-panel-body {
		min-height: 0;
		padding: 0.6rem 0.7rem;
		overflow-y: auto;
	}
</style>
