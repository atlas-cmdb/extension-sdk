/**
 * Placement math for floating boxes (dropdown menus, tooltips, context menus). Pure functions on
 * viewport coordinates, so they can be unit tested without a DOM.
 */

export type Rect = { left: number; top: number; width: number; height: number };
export type Size = { width: number; height: number };
export type Side = 'top' | 'bottom' | 'left' | 'right';
export type Align = 'start' | 'center' | 'end';

export type Placement = {
	left: number;
	top: number;
	/** The side the box ended up on (it flips when the preferred side has no room). */
	side: Side;
	/** Set when the box is taller than the room it got: cap its height and let it scroll. */
	maxHeight?: number;
	/** Set when the box is wider than the viewport allows. */
	maxWidth?: number;
};

export type PlaceOptions = {
	side?: Side;
	align?: Align;
	/** Distance between anchor and box. */
	gap?: number;
	/** Distance kept from the viewport edges. */
	padding?: number;
};

const opposite: Record<Side, Side> = { top: 'bottom', bottom: 'top', left: 'right', right: 'left' };

export function clamp(value: number, min: number, max: number): number {
	return Math.min(Math.max(value, min), Math.max(min, max));
}

/**
 * Where to put the box along the anchor's edge: `start` lines up the leading edges, `end` the
 * trailing ones, `center` the middles. `start`/`end` swap when the box would leave the viewport.
 */
function alongEdge(
	anchorStart: number,
	anchorLength: number,
	boxLength: number,
	viewportLength: number,
	align: Align,
	padding: number
): { position: number; max?: number } {
	const room = viewportLength - 2 * padding;
	if (boxLength > room) return { position: padding, max: room };

	const atStart = anchorStart;
	const atEnd = anchorStart + anchorLength - boxLength;
	const fitsAt = (p: number) => p >= padding && p + boxLength <= viewportLength - padding;

	let position: number;
	if (align === 'center') position = anchorStart + (anchorLength - boxLength) / 2;
	else if (align === 'start') position = fitsAt(atStart) || !fitsAt(atEnd) ? atStart : atEnd;
	else position = fitsAt(atEnd) || !fitsAt(atStart) ? atEnd : atStart;

	return { position: clamp(position, padding, viewportLength - padding - boxLength) };
}

/**
 * Place `box` next to `anchor`: on the preferred side when it fits, else on the opposite side
 * when that fits, else on whichever side has more room (capped with `maxHeight`/`maxWidth`).
 */
export function placeFloating(
	anchor: Rect,
	box: Size,
	viewport: Size,
	{ side = 'bottom', align = 'center', gap = 4, padding = 8 }: PlaceOptions = {}
): Placement {
	const vertical = side === 'top' || side === 'bottom';
	const roomOn = (s: Side) => {
		switch (s) {
			case 'top':
				return anchor.top - gap - padding;
			case 'bottom':
				return viewport.height - (anchor.top + anchor.height) - gap - padding;
			case 'left':
				return anchor.left - gap - padding;
			case 'right':
				return viewport.width - (anchor.left + anchor.width) - gap - padding;
		}
	};
	const need = vertical ? box.height : box.width;

	let chosen = side;
	if (roomOn(side) < need) {
		const other = opposite[side];
		if (roomOn(other) >= need || roomOn(other) > roomOn(side)) chosen = other;
	}
	const room = Math.max(0, roomOn(chosen));
	const length = Math.min(need, room);

	let main: number;
	switch (chosen) {
		case 'top':
			main = anchor.top - gap - length;
			break;
		case 'bottom':
			main = anchor.top + anchor.height + gap;
			break;
		case 'left':
			main = anchor.left - gap - length;
			break;
		case 'right':
			main = anchor.left + anchor.width + gap;
			break;
	}

	const cross = vertical
		? alongEdge(anchor.left, anchor.width, box.width, viewport.width, align, padding)
		: alongEdge(anchor.top, anchor.height, box.height, viewport.height, align, padding);

	const placement: Placement = vertical
		? { left: cross.position, top: main, side: chosen }
		: { left: main, top: cross.position, side: chosen };
	if (need > room) {
		if (vertical) placement.maxHeight = room;
		else placement.maxWidth = room;
	}
	if (cross.max !== undefined) {
		if (vertical) placement.maxWidth = cross.max;
		else placement.maxHeight = cross.max;
	}
	return placement;
}

/**
 * Place a box centred on the anchor's middle (vertically), e.g. a menu that opens over its
 * trigger; `align` works as in `placeFloating` along the horizontal axis.
 */
export function placeOver(
	anchor: Rect,
	box: Size,
	viewport: Size,
	{ align = 'start', padding = 8 }: Pick<PlaceOptions, 'align' | 'padding'> = {}
): Placement {
	const cross = alongEdge(anchor.left, anchor.width, box.width, viewport.width, align, padding);
	const room = viewport.height - 2 * padding;
	const height = Math.min(box.height, room);
	const top = clamp(anchor.top + (anchor.height - height) / 2, padding, viewport.height - padding - height);
	const placement: Placement = { left: cross.position, top, side: 'bottom' };
	if (box.height > room) placement.maxHeight = room;
	if (cross.max !== undefined) placement.maxWidth = cross.max;
	return placement;
}

/**
 * Place a box at a point (a context menu at the pointer): it opens to the right of and below the
 * point, and to the left or above where there is no room, always inside the viewport.
 */
export function placeAtPoint(
	x: number,
	y: number,
	box: Size,
	viewport: Size,
	padding = 8
): { left: number; top: number } {
	const left = x + box.width <= viewport.width - padding ? x : x - box.width;
	const top = y + box.height <= viewport.height - padding ? y : y - box.height;
	return {
		left: clamp(left, padding, viewport.width - padding - box.width),
		top: clamp(top, padding, viewport.height - padding - box.height)
	};
}

/** A DOMRect-like as a plain `Rect`. */
export function toRect(r: { left: number; top: number; width: number; height: number }): Rect {
	return { left: r.left, top: r.top, width: r.width, height: r.height };
}

/** The element's viewport size (falls back to the window when there is no element). */
export function viewportOf(win: Window = window): Size {
	return { width: win.innerWidth, height: win.innerHeight };
}
