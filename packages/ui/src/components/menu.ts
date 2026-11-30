/** Keyboard movement in a menu of items, some of them disabled. */

type MenuEntry = { label?: string; disabled?: boolean };

/**
 * The next enabled item after `from` in direction `step`, wrapping around; -1 when every item is
 * disabled. `from` may be -1 (before the first) or `items.length` (after the last).
 */
export function stepEnabled(items: readonly MenuEntry[], from: number, step: 1 | -1): number {
	const count = items.length;
	if (count === 0) return -1;
	let index = from;
	for (let tries = 0; tries < count; tries++) {
		index = (((index + step) % count) + count) % count;
		if (!items[index]?.disabled) return index;
	}
	return -1;
}

/**
 * The next enabled item after `from` whose label starts with `key` (case-insensitive), wrapping
 * around; -1 when none does. Typing a letter in a menu jumps there.
 */
export function findByInitial(items: readonly MenuEntry[], from: number, key: string): number {
	const count = items.length;
	const wanted = key.toLocaleLowerCase();
	for (let offset = 1; offset <= count; offset++) {
		const index = (((from + offset) % count) + count) % count;
		const item = items[index];
		if (!item || item.disabled) continue;
		if ((item.label ?? '').trim().toLocaleLowerCase().startsWith(wanted)) return index;
	}
	return -1;
}
