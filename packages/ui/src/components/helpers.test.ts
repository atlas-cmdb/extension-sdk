import { describe, expect, it } from 'vitest';
import { classes, styleWith } from './css.js';
import { findByInitial, stepEnabled } from './menu.js';
import { markdownToPlainText, renderMarkdown } from './markdown.js';
import { popupFeatures } from './popout.js';
import { resolveTheme } from './theme.js';

describe('menu keys', () => {
	const items = [{ label: 'Open' }, { label: 'Move', disabled: true }, { label: 'Mount' }, { label: 'Remove' }];

	it('steps over disabled items and wraps', () => {
		expect(stepEnabled(items, -1, 1)).toBe(0);
		expect(stepEnabled(items, 0, 1)).toBe(2);
		expect(stepEnabled(items, 3, 1)).toBe(0);
		expect(stepEnabled(items, 0, -1)).toBe(3);
		expect(stepEnabled(items, items.length, -1)).toBe(3);
		expect(stepEnabled([{ disabled: true }], -1, 1)).toBe(-1);
		expect(stepEnabled([], -1, 1)).toBe(-1);
	});

	it('jumps to the next item with that initial', () => {
		expect(findByInitial(items, 0, 'm')).toBe(2);
		expect(findByInitial(items, 2, 'M')).toBe(2);
		expect(findByInitial(items, 3, 'o')).toBe(0);
		expect(findByInitial(items, 0, 'x')).toBe(-1);
	});
});

describe('styleWith', () => {
	it('appends declarations after the caller style, skipping empty ones', () => {
		expect(styleWith('flex-wrap: wrap', { display: 'flex', gap: null, width: false })).toBe('flex-wrap: wrap; display: flex;');
		expect(styleWith(undefined, {})).toBeUndefined();
		expect(classes('a', false, null, 'b')).toBe('a b');
	});
});

describe('markdown', () => {
	it('reduces markdown to text', () => {
		const text = markdownToPlainText('# Rack **A**\n\nSee [the docs](https://example.com) and `cfg`.\n\n- one\n- two\n\n```\ncode\n```');
		expect(text).toBe('Rack A\nSee the docs and cfg.\none\ntwo');
		expect(markdownToPlainText('Tom &amp; Jerry <b>bold</b>')).toBe('Tom & Jerry bold');
		expect(markdownToPlainText('')).toBe('');
		expect(markdownToPlainText(null)).toBe('');
	});

	it('returns escaped text without a DOM to sanitise with', () => {
		expect(renderMarkdown('<img src=x onerror=alert(1)>\nnext')).toBe('<p>&lt;img src=x onerror=alert(1)&gt;<br>next</p>');
		expect(renderMarkdown('  ')).toBe('');
	});
});

describe('theme', () => {
	it('follows data-theme, else the system preference', () => {
		expect(resolveTheme('dark', false)).toBe('dark');
		expect(resolveTheme('light', true)).toBe('light');
		expect(resolveTheme(undefined, true)).toBe('dark');
		expect(resolveTheme('auto', false)).toBe('light');
	});
});

describe('popupFeatures', () => {
	it('centres the popup over the opener', () => {
		expect(popupFeatures(400, 300, { screenX: 100, screenY: 50, outerWidth: 1200, outerHeight: 900 })).toBe(
			'popup=yes,width=400,height=300,left=500,top=350'
		);
	});
});
