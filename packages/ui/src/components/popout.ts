/**
 * Pop-out windows for `Popout.svelte`: a same-origin blank window that mirrors this page's
 * stylesheets and `<html>` attributes (theme), with one root element to mount content into.
 */

export type PopoutScope = {
	/** The window the content is in (this one while docked). */
	window: Window;
	/** Whether the content is in its own window. */
	popped: boolean;
	/** Bring the pop-out window to the front. */
	focus: () => void;
	/** Put the content back in the page. */
	close: () => void;
};

export type PopoutWindow = {
	window: Window;
	root: HTMLElement;
	close: () => void;
};

/** `window.open` features for a popup of this size, centred over the opener. */
export function popupFeatures(
	width: number,
	height: number,
	opener: { screenX: number; screenY: number; outerWidth: number; outerHeight: number }
): string {
	const left = Math.max(0, Math.round(opener.screenX + (opener.outerWidth - width) / 2));
	const top = Math.max(0, Math.round(opener.screenY + (opener.outerHeight - height) / 2));
	return `popup=yes,width=${Math.round(width)},height=${Math.round(height)},left=${left},top=${top}`;
}

function copyStyles(from: Document, to: Document) {
	for (const old of to.head.querySelectorAll('[data-atlas-popout-style]')) old.remove();
	for (const node of from.querySelectorAll<HTMLElement>('style, link[rel="stylesheet"]')) {
		const copy = node.cloneNode(true) as HTMLElement;
		if (copy instanceof HTMLLinkElement) copy.href = (node as HTMLLinkElement).href; // absolute
		copy.setAttribute('data-atlas-popout-style', '');
		to.head.appendChild(copy);
	}
	try {
		const sheets = from.adoptedStyleSheets.map((sheet) => {
			const copy = new (to.defaultView as Window & typeof globalThis).CSSStyleSheet();
			copy.replaceSync([...sheet.cssRules].map((rule) => rule.cssText).join('\n'));
			return copy;
		});
		to.adoptedStyleSheets = sheets;
	} catch {
		// constructed sheets are an extra; the copied <style>s carry the page's look
	}
}

function copyRootAttributes(from: HTMLElement, to: HTMLElement) {
	for (const { name } of [...to.attributes]) if (!from.hasAttribute(name)) to.removeAttribute(name);
	for (const { name, value } of [...from.attributes]) to.setAttribute(name, value);
}

/** Open (or reuse, by `name`) a pop-out window; null when the browser blocked it. */
export function openPopoutWindow(options: {
	name: string;
	title: string;
	width: number;
	height: number;
	rootClass?: string;
	onclose: () => void;
}): PopoutWindow | null {
	let win: Window | null;
	try {
		win = window.open('', options.name, popupFeatures(options.width, options.height, window));
	} catch {
		return null;
	}
	if (!win) return null;

	let doc: Document;
	try {
		doc = win.document; // throws when a window with this name went to another origin
	} catch {
		return null;
	}

	doc.title = options.title;
	if (!doc.head.querySelector('meta[charset]')) {
		const meta = doc.createElement('meta');
		meta.setAttribute('charset', 'utf-8');
		doc.head.prepend(meta);
	}
	copyStyles(document, doc);
	copyRootAttributes(document.documentElement, doc.documentElement);

	doc.body.replaceChildren();
	doc.body.style.margin = '0';
	const root = doc.createElement('div');
	root.className = options.rootClass ?? '';
	root.style.cssText = 'display: flex; flex-direction: column; height: 100vh; min-height: 0; overflow: auto;';
	doc.body.appendChild(root);

	// keep the look in step: theme switches, styles added later (lazy components, dev reloads)
	const rootObserver = new MutationObserver(() => copyRootAttributes(document.documentElement, doc.documentElement));
	rootObserver.observe(document.documentElement, { attributes: true });
	let queued = false;
	const headObserver = new MutationObserver(() => {
		if (queued) return;
		queued = true;
		queueMicrotask(() => {
			queued = false;
			if (!win!.closed) copyStyles(document, doc);
		});
	});
	headObserver.observe(document.head, { childList: true, subtree: true, characterData: true });

	let done = false;
	const finish = () => {
		if (done) return;
		done = true;
		rootObserver.disconnect();
		headObserver.disconnect();
		clearInterval(poll);
		win!.removeEventListener('pagehide', closedByUser);
	};
	const closedByUser = () => {
		if (done) return;
		finish();
		options.onclose();
	};
	win.addEventListener('pagehide', closedByUser);
	// some browsers skip `pagehide` for popups closed from their own chrome
	const poll = setInterval(() => win!.closed && closedByUser(), 500);

	return {
		window: win,
		root,
		close: () => {
			finish();
			if (!win!.closed) win!.close();
		}
	};
}
