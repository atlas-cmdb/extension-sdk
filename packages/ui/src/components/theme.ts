/**
 * The page's colour mode as a Svelte store. Atlas sets `data-theme="light" | "dark"` on `<html>`;
 * the store follows that attribute (MutationObserver) and, while it is missing, the system
 * preference. Use it to redraw canvas/WebGL content when the theme changes:
 *
 * ```ts
 * import { theme } from '@atlas-cmdb/ui/components';
 * theme.subscribe((mode) => redraw(mode));
 * ```
 */
import { readable, type Readable } from 'svelte/store';

export type ThemeMode = 'light' | 'dark';

/** The mode for a `data-theme` value, falling back to the system preference. */
export function resolveTheme(dataTheme: string | null | undefined, prefersDark: boolean): ThemeMode {
	if (dataTheme === 'dark' || dataTheme === 'light') return dataTheme;
	return prefersDark ? 'dark' : 'light';
}

const darkQuery = () =>
	typeof window !== 'undefined' && typeof window.matchMedia === 'function'
		? window.matchMedia('(prefers-color-scheme: dark)')
		: null;

/** The current mode, read from the document (light outside a browser). */
export function currentTheme(): ThemeMode {
	if (typeof document === 'undefined') return 'light';
	return resolveTheme(document.documentElement.dataset.theme, darkQuery()?.matches ?? false);
}

export const theme: Readable<ThemeMode> = readable<ThemeMode>(currentTheme(), (set) => {
	if (typeof document === 'undefined') return;
	const update = () => set(currentTheme());
	update();
	const observer = new MutationObserver(update);
	observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
	const query = darkQuery();
	query?.addEventListener('change', update);
	return () => {
		observer.disconnect();
		query?.removeEventListener('change', update);
	};
});
