import { describe, expect, it } from 'vitest';
import { cellText, columnValue, gridMinWidth, gridTracks, nextSort, searchRows, sortRows } from './data-grid.js';

const rows = [
	{ name: 'node-10', size: 2, seen: null as Date | null },
	{ name: 'node-2', size: 10, seen: new Date('2026-01-02') },
	{ name: '', size: 1, seen: new Date('2026-01-01') }
];
const names = (list: typeof rows) => list.map((row) => row.name);

describe('data grid', () => {
	it('reads a column by its id or its value function', () => {
		expect(columnValue(rows[0]!, { id: 'name' })).toBe('node-10');
		expect(columnValue(rows[0]!, { id: 'x', value: (row) => row.size * 2 })).toBe(4);
		expect(cellText(undefined)).toBe('');
		expect(cellText(0)).toBe('0');
		expect(cellText(new Date('nope'))).toBe('');
	});

	it('sorts naturally and by value, with empty values last both ways', () => {
		expect(names(sortRows(rows, { id: 'name' }, 'asc'))).toEqual(['node-2', 'node-10', '']);
		expect(names(sortRows(rows, { id: 'name' }, 'desc'))).toEqual(['node-10', 'node-2', '']);
		expect(names(sortRows(rows, { id: 'size' }, 'desc'))).toEqual(['node-2', 'node-10', '']);
		expect(names(sortRows(rows, { id: 'seen' }, 'desc'))).toEqual(['node-2', '', 'node-10']);
	});

	it('finds rows that hold every word in any column', () => {
		const columns = [{ id: 'name' }, { id: 'size' }];
		expect(names(searchRows(rows, columns, ' NODE 10 '))).toEqual(['node-10', 'node-2']);
		expect(searchRows(rows, columns, 'node-3')).toEqual([]);
		expect(searchRows(rows, columns, '')).toHaveLength(3);
	});

	it('cycles the sort of a header', () => {
		const first = nextSort(null, { id: 'a' });
		expect(first).toEqual({ column: 'a', direction: 'asc' });
		const second = nextSort(first, { id: 'a' });
		expect(second).toEqual({ column: 'a', direction: 'desc' });
		expect(nextSort(second, { id: 'a' })).toBeNull();
		expect(nextSort(second, { id: 'a' }, true)).toEqual(first);
		expect(nextSort(second, { id: 'b', sortFirst: 'desc' })).toEqual({ column: 'b', direction: 'desc' });
	});

	it('sizes columns', () => {
		const columns = [{ width: 90 }, { minWidth: 200, grow: 3 }, {}];
		expect(gridTracks(columns)).toBe('90px minmax(200px, 3fr) minmax(128px, 1fr)');
		expect(gridMinWidth(columns)).toBe(418);
	});
});
