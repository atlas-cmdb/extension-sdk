import { describe, expect, it } from 'vitest';
import { anchorOf, boxesOverlap, clampToArea, cornerAnchor, findFreeSpot, pointOf, snapAnchor } from './floating.js';

const area = { left: 16, top: 16, right: 1184, bottom: 784 };
const size = { width: 240, height: 200 };

describe('floating panel geometry', () => {
	it('anchors to the nearest corner and back', () => {
		const point = { left: 900, top: 500 };
		const anchor = anchorOf(point, size, area);
		expect(anchor).toEqual({ h: 'right', x: 1184 - 900 - 240, v: 'bottom', y: 784 - 500 - 200 });
		expect(pointOf(anchor, size, area)).toEqual(point);
	});

	it('keeps its corner when the area changes', () => {
		const anchor = anchorOf({ left: 900, top: 500 }, size, area);
		const wider = { ...area, right: 1584 };
		expect(pointOf(anchor, size, wider).left).toBe(1300);
	});

	it('clamps into the area', () => {
		expect(clampToArea({ left: -50, top: 2000 }, size, area)).toEqual({ left: 16, top: 784 - 200 });
	});

	it('maps corners and snaps near edges', () => {
		expect(cornerAnchor('bottom-left')).toEqual({ h: 'left', x: 0, v: 'bottom', y: 0 });
		expect(snapAnchor({ h: 'left', x: 10, v: 'top', y: 40 }, 16)).toEqual({ h: 'left', x: 0, v: 'top', y: 40 });
	});

	it('detects overlap with a gap', () => {
		const a = { left: 0, top: 0, width: 100, height: 100 };
		expect(boxesOverlap(a, { left: 104, top: 0, width: 10, height: 10 })).toBe(false);
		expect(boxesOverlap(a, { left: 104, top: 0, width: 10, height: 10 }, 8)).toBe(true);
	});

	it('keeps the preferred spot when it is free', () => {
		expect(findFreeSpot({ left: 16, top: 16 }, size, area, [])).toEqual({ left: 16, top: 16 });
	});

	it('moves beside a panel that is in the way', () => {
		const other = { left: 16, top: 16, width: 240, height: 200 };
		expect(findFreeSpot({ left: 16, top: 16 }, size, area, [other], 8)).toEqual({ left: 16, top: 224 });
	});

	it('overlaps rather than leaving the area when nothing is free', () => {
		const full = { left: 16, top: 16, width: 1168, height: 768 };
		expect(findFreeSpot({ left: 100, top: 100 }, size, area, [full])).toEqual({ left: 100, top: 100 });
	});
});
