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
	/**
	 * Atlas 1.7+ (`atlasApi` ^1.7): other extensions this one declares in `dependencies` or
	 * `optionalDependencies`.
	 */
	extensions?: {
		/** Installed version when the extension works in this organisation, else null. */
		version(extension: string): string | null;
		/** Call a function the other extension shares, as the signed-in user. */
		call<T = unknown>(extension: string, fn: string, input?: unknown): Promise<T>;
	};
	/** Navigate inside the organisation: `navigate('x/<extension>/<page>')` or an absolute path. */
	navigate(path: string): Promise<void>;
	toast(message: string, variant?: 'success' | 'info' | 'warning' | 'danger'): void;
	openAsset(assetId: string): Promise<void>;
	confirm(message: string): Promise<boolean>;
	/**
	 * Atlas 1.4+ (`atlasApi` ^1.4): the header Atlas draws above a page, with the manifest's
	 * `title` and `description`. Not on full-screen pages; elsewhere the setters do nothing and
	 * `actionsSlot()` is null.
	 */
	page?: {
		/** Replace the manifest title, e.g. with a record's name; `null` restores it. */
		setTitle(title: string | null): void;
		/** Replace the manifest description; `null` restores it. */
		setDescription(description: string | null): void;
		/** Element on the right of the header: append the page's buttons to it. */
		actionsSlot(): HTMLElement | null;
	};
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

/** A column of `contributes.import`, as the planner gets it back. */
export type ImportColumn = {
	name: string;
	label?: string;
	description: string;
	aliases?: string[];
	text?: boolean;
	options?: string[];
};

/** A spreadsheet row Atlas hands an import planner (atlasApi 1.3). */
export type ImportPlannerRow = {
	/** the sheet row number; `row:<row>` names this row's asset (and category) in the result */
	row: number;
	action: 'create' | 'update';
	/** the existing asset of an update; null for a new one */
	asset_id: string | null;
	name: string;
	/** `id` is null for a category the import creates */
	category: { id: string | null; label: string; switched_on: boolean } | null;
	/** Atlas found errors in the row; it is not imported until they are fixed */
	has_errors: boolean;
	/** the package's columns that are filled in, by column name */
	cells: Record<string, string | number | boolean>;
};

/** `planImport(input)`'s input: the rows that fill one of the package's columns or are in a category it is on for. */
export type ImportPlannerInput = {
	extension: string;
	columns: ImportColumn[];
	rows: ImportPlannerRow[];
};

/**
 * What `planImport` returns. Atlas shows the row issues in the import preview (errors block the
 * import) and commits `switch_on` and `ops` with the core rows, in one change.
 */
export type ImportPlannerResult = {
	rows?: { row: number; errors?: string[]; warnings?: string[] }[];
	warnings?: string[];
	/** categories to switch the package on for: ids, or `row:<row>` for that row's category */
	switch_on?: string[];
	/** change-set operations (`atlas.api.changes`); `row:<row>` is the asset of that row; no `asset.delete` */
	ops?: unknown[];
};

/**
 * The element of `contributes.import`: Atlas creates it hidden on the import page, assigns
 * `atlas` and calls `planImport`. With Svelte, export the function from the component
 * (`export async function planImport(…)`), which makes it a method of the custom element.
 */
export type ImportPlannerElement = HTMLElement & {
	atlas?: AtlasContext;
	planImport(input: ImportPlannerInput): Promise<ImportPlannerResult>;
};
