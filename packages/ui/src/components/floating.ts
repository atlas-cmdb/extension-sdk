/**
 * Geometry for draggable floating panels (`FloatingPanel.svelte`). A panel's place is kept as an
 * offset from the nearest corner of the usable area (`PanelAnchor`), so it keeps that corner when
 * the window is resized. Pure functions, unit tested.
 */

export type Point = { left: number; top: number };
export type Size = { width: number; height: number };
export type Box = Point & Size;
/** The usable area in viewport coordinates. */
export type Area = { left: number; top: number; right: number; bottom: number };
export type PanelCorner = 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';
export type PanelAnchor = { h: 'left' | 'right'; x: number; v: 'top' | 'bottom'; y: number };

/** Keep a box of `size` at `point` inside the area (top/left win when it is too big). */
export function clampToArea(point: Point, size: Size, area: Area): Point {
	return {
		left: Math.max(area.left, Math.min(point.left, area.right - size.width)),
		top: Math.max(area.top, Math.min(point.top, area.bottom - size.height))
	};
}

/** The anchor (nearest corner + offsets) of a box at `point`. */
export function anchorOf(point: Point, size: Size, area: Area): PanelAnchor {
	const fromLeft = point.left - area.left;
	const fromRight = area.right - point.left - size.width;
	const fromTop = point.top - area.top;
	const fromBottom = area.bottom - point.top - size.height;
	return {
		h: fromLeft <= fromRight ? 'left' : 'right',
		x: Math.max(0, Math.round(Math.min(fromLeft, fromRight))),
		v: fromTop <= fromBottom ? 'top' : 'bottom',
		y: Math.max(0, Math.round(Math.min(fromTop, fromBottom)))
	};
}

/** Where a box of `size` with `anchor` sits in the area. */
export function pointOf(anchor: PanelAnchor, size: Size, area: Area): Point {
	return clampToArea(
		{
			left: anchor.h === 'left' ? area.left + anchor.x : area.right - anchor.x - size.width,
			top: anchor.v === 'top' ? area.top + anchor.y : area.bottom - anchor.y - size.height
		},
		size,
		area
	);
}

export function cornerAnchor(corner: PanelCorner): PanelAnchor {
	return {
		h: corner.endsWith('left') ? 'left' : 'right',
		x: 0,
		v: corner.startsWith('top') ? 'top' : 'bottom',
		y: 0
	};
}

/** Offsets within `threshold` of an edge become 0: a dropped panel sticks to edges and corners. */
export function snapAnchor(anchor: PanelAnchor, threshold: number): PanelAnchor {
	return { ...anchor, x: anchor.x < threshold ? 0 : anchor.x, y: anchor.y < threshold ? 0 : anchor.y };
}

/** Whether two boxes come closer than `gap`. */
export function boxesOverlap(a: Box, b: Box, gap = 0): boolean {
	return (
		a.left < b.left + b.width + gap &&
		b.left < a.left + a.width + gap &&
		a.top < b.top + b.height + gap &&
		b.top < a.top + a.height + gap
	);
}

/**
 * `preferred` when the box fits there without touching `others`; else the nearest spot that does
 * (beside one of the others, or in a corner of the area); else `preferred` (overlapping beats
 * leaving the screen).
 */
export function findFreeSpot(preferred: Point, size: Size, area: Area, others: Box[], gap = 8): Point {
	const tolerance = 0.5;
	const fits = (p: Point) =>
		p.left >= area.left - tolerance &&
		p.top >= area.top - tolerance &&
		p.left + size.width <= area.right + tolerance &&
		p.top + size.height <= area.bottom + tolerance &&
		others.every((other) => !boxesOverlap({ ...p, ...size }, other, gap - tolerance));
	if (fits(preferred)) return preferred;

	const candidates: Point[] = [];
	for (const o of others) {
		const right = o.left + o.width + gap;
		const left = o.left - size.width - gap;
		const below = o.top + o.height + gap;
		const above = o.top - size.height - gap;
		candidates.push(
			{ left: right, top: preferred.top },
			{ left, top: preferred.top },
			{ left: preferred.left, top: below },
			{ left: preferred.left, top: above },
			{ left: right, top: o.top },
			{ left, top: o.top },
			{ left: o.left, top: below },
			{ left: o.left, top: above }
		);
	}
	candidates.push(
		{ left: area.left, top: area.top },
		{ left: area.right - size.width, top: area.top },
		{ left: area.left, top: area.bottom - size.height },
		{ left: area.right - size.width, top: area.bottom - size.height }
	);
	const distance = (p: Point) => (p.left - preferred.left) ** 2 + (p.top - preferred.top) ** 2;
	let best: Point | undefined;
	for (const candidate of candidates)
		if (fits(candidate) && (!best || distance(candidate) < distance(best))) best = candidate;
	return best ?? preferred;
}
