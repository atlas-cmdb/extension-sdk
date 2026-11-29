import { describe, expect, it } from 'vitest';
import { clamp, placeAtPoint, placeFloating, placeOver } from './position.js';

const viewport = { width: 1000, height: 800 };
const anchor = { left: 400, top: 300, width: 100, height: 30 };
const box = { width: 200, height: 150 };

describe('placeFloating', () => {
	it('puts the box below the anchor, centred', () => {
		expect(placeFloating(anchor, box, viewport, { side: 'bottom', gap: 4 })).toEqual({
			left: 350,
			top: 334,
			side: 'bottom'
		});
	});

	it('aligns start and end edges', () => {
		expect(placeFloating(anchor, box, viewport, { align: 'start' }).left).toBe(400);
		expect(placeFloating(anchor, box, viewport, { align: 'end' }).left).toBe(300);
	});

	it('flips to the other side when the preferred one has no room', () => {
		const low = { ...anchor, top: 700 };
		const placed = placeFloating(low, box, viewport, { side: 'bottom', gap: 4 });
		expect(placed.side).toBe('top');
		expect(placed.top).toBe(700 - 4 - 150);

		const high = { ...anchor, top: 20 };
		expect(placeFloating(high, box, viewport, { side: 'top' }).side).toBe('bottom');
	});

	it('takes the roomier side and caps the height when neither fits', () => {
		const tall = { width: 200, height: 700 };
		const placed = placeFloating({ ...anchor, top: 500 }, tall, viewport, { side: 'bottom', gap: 4, padding: 8 });
		expect(placed.side).toBe('top');
		expect(placed.maxHeight).toBe(500 - 4 - 8);
		expect(placed.top).toBe(8);
	});

	it('swaps start for end near the right edge and stays in the viewport', () => {
		const right = { left: 900, top: 300, width: 80, height: 30 };
		expect(placeFloating(right, box, viewport, { align: 'start' }).left).toBe(900 + 80 - 200);
		const centred = placeFloating({ left: 980, top: 300, width: 10, height: 30 }, box, viewport, { padding: 8 });
		expect(centred.left).toBe(1000 - 8 - 200);
	});

	it('caps the width of a box wider than the viewport', () => {
		const wide = placeFloating(anchor, { width: 1200, height: 50 }, viewport, { padding: 8 });
		expect(wide.left).toBe(8);
		expect(wide.maxWidth).toBe(1000 - 16);
	});

	it('places beside the anchor for left and right', () => {
		const right = placeFloating(anchor, { width: 80, height: 20 }, viewport, { side: 'right', gap: 8 });
		expect(right).toEqual({ left: 508, top: 305, side: 'right' });
		const nearRightEdge = { left: 950, top: 300, width: 40, height: 30 };
		expect(placeFloating(nearRightEdge, { width: 80, height: 20 }, viewport, { side: 'right' }).side).toBe('left');
	});
});

describe('placeOver', () => {
	it('centres the box vertically on the anchor', () => {
		expect(placeOver(anchor, box, viewport, { align: 'start' })).toEqual({ left: 400, top: 240, side: 'bottom' });
	});
});

describe('placeAtPoint', () => {
	it('opens right and below the point', () => {
		expect(placeAtPoint(100, 100, box, viewport)).toEqual({ left: 100, top: 100 });
	});

	it('opens left or above near the edges', () => {
		expect(placeAtPoint(950, 750, box, viewport)).toEqual({ left: 750, top: 600 });
	});

	it('stays inside the viewport', () => {
		expect(placeAtPoint(100, 100, { width: 200, height: 900 }, viewport, 8)).toEqual({ left: 100, top: 8 });
	});
});

describe('clamp', () => {
	it('keeps min when max is below it', () => {
		expect(clamp(5, 10, 2)).toBe(10);
		expect(clamp(50, 0, 20)).toBe(20);
	});
});
