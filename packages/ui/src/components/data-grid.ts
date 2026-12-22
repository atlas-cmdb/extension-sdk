/** Pure logic behind `DataGrid.svelte`; names follow the DataGrid of Atlas core. */

export type SortDirection = 'asc' | 'desc';
export type GridSort = { column: string; direction: SortDirection };
/** What a column sorts, searches and shows by; empty values sort last in both directions. */
export type GridValue = string | number | boolean | Date | null | undefined;

type Valued<T> = { id: string; value?: (row: T) => GridValue };

/** A column's value: `value(row)`, or the row's property named like the column. */
export function columnValue<T>(row: T, column: Valued<T>): GridValue {
	return column.value ? column.value(row) : ((row as Record<string, unknown>)[column.id] as GridValue);
}

export const isEmpty = (value: GridValue) =>
	value === null || value === undefined || value === '' || (value instanceof Date && Number.isNaN(value.getTime()));

/** A value as cell text. */
export function cellText(value: GridValue): string {
	if (isEmpty(value)) return '';
	if (value instanceof Date) return value.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
	if (typeof value === 'object') return JSON.stringify(value);
	return String(value);
}

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

/** Rows by a column: numbers and dates by value, text naturally ("node-2" before "node-10"); stable. */
export function sortRows<T>(rows: readonly T[], column: Valued<T>, direction: SortDirection): T[] {
	const sign = direction === 'asc' ? 1 : -1;
	return rows
		.map((row) => ({ row, value: columnValue(row, column) }))
		.sort((a, b) => {
			const empty = Number(isEmpty(a.value)) - Number(isEmpty(b.value));
			if (empty || isEmpty(a.value)) return empty;
			const [x, y] = [a.value, b.value].map((value) => (value instanceof Date ? value.getTime() : value));
			if (typeof x === 'string' || typeof y === 'string') return sign * collator.compare(String(x), String(y));
			return sign * (Number(x) - Number(y));
		})
		.map(({ row }) => row);
}

/** Rows in which every word of `text` occurs in some column. */
export function searchRows<T>(rows: readonly T[], columns: readonly Valued<T>[], text: string): T[] {
	const words = text.toLowerCase().split(/\s+/).filter(Boolean);
	if (!words.length) return [...rows];
	return rows.filter((row) => {
		const content = columns.map((column) => cellText(columnValue(row, column))).join('\n').toLowerCase();
		return words.every((word) => content.includes(word));
	});
}

/**
 * The sort after a click on a header: the column's first direction, then the other, then none.
 * With `always` it keeps switching between the two (a server always sorts by something).
 */
export function nextSort(
	current: GridSort | null,
	column: { id: string; sortFirst?: SortDirection },
	always = false
): GridSort | null {
	const first = column.sortFirst ?? 'asc';
	const second = first === 'asc' ? 'desc' : 'asc';
	if (current?.column !== column.id) return { column: column.id, direction: first };
	if (current.direction === first) return { column: column.id, direction: second };
	return always ? { column: column.id, direction: first } : null;
}

type Sized = { width?: number; minWidth?: number; grow?: number };

/** CSS grid tracks: a fixed width in pixels, or a minimum that grows. */
export const gridTracks = (columns: readonly Sized[]) =>
	columns.map((c) => (c.width ? `${c.width}px` : `minmax(${c.minWidth ?? 128}px, ${c.grow ?? 1}fr)`)).join(' ');

/** Below this width the grid scrolls sideways instead of squeezing its columns. */
export const gridMinWidth = (columns: readonly Sized[]) =>
	columns.reduce((sum, c) => sum + (c.width ?? c.minWidth ?? 128), 0);
