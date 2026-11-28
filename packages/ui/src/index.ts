/**
 * Types and helpers for Atlas extension UIs (custom elements).
 *
 * Atlas mounts each contributed element into a slot and assigns three properties:
 * `atlas` (this context), `data` (result of the page's `load` function) and `context`
 * (slot specific: `{ params }` for a page, `{ asset }` for an asset tab, `{ size }` for a widget).
 * The host also adopts the Atlas theme (`@atlas-cmdb/ui/theme.css`) into the element's
 * shadow root, inside `@layer atlas-base`, so the extension's own styles always win.
 */

export type AtlasContext = {
	org: { id: string; name: string };
	user: { id: string; name: string; permissions: string[] };
	extension: { key: string };
	api: {
		/** Call a function the extension declares in `functions`; runs in its server part. */
		call<T = unknown>(fn: string, input?: unknown): Promise<T>;
		/**
		 * URL of a function that answers with a file (`ctx.file`), for links and `<img>`:
		 * inline for images, PDFs and plain text when `inline` is set, a download otherwise.
		 */
		fileUrl(fn: string, input?: unknown, options?: { inline?: boolean }): string;
	};
	/** Navigate inside the organisation: `navigate('x/<extension>/<page>')` or an absolute path. */
	navigate(path: string): Promise<void>;
	toast(message: string, variant?: 'success' | 'info' | 'warning' | 'danger'): void;
	openAsset(assetId: string): Promise<void>;
	confirm(message: string): Promise<boolean>;
	theme: { mode: 'light' | 'dark' };
};

export type PageContext = { params: Record<string, string> };
export type AssetTabContext = { asset: { id: string; name: string } };
export type WidgetContext = { size: '1x1' | '2x1' | '2x2' };

/** Event an element dispatches to show a count badge (asset tabs): `count(this, 3)`. */
export const COUNT_EVENT = 'atlas:count';

export function count(element: HTMLElement, value: number) {
	element.dispatchEvent(new CustomEvent(COUNT_EVENT, { detail: value, bubbles: true, composed: true }));
}

/**
 * Adopt the Atlas theme into a shadow root yourself (only needed outside Atlas, e.g. a local
 * preview page): `adoptTheme(this.shadowRoot, css)` with `css` imported from `@atlas-cmdb/ui/theme.css?inline`.
 */
export function adoptTheme(root: ShadowRoot, css: string) {
	const sheet = new CSSStyleSheet();
	sheet.replaceSync(css);
	root.adoptedStyleSheets = [sheet, ...root.adoptedStyleSheets];
}
