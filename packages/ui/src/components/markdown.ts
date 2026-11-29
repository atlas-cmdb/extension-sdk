/**
 * Markdown helpers: `renderMarkdown` turns Markdown (GitHub flavour, single line breaks kept)
 * into sanitised HTML (DOMPurify); `markdownToPlainText` strips it to readable text, e.g. for a
 * one-line preview or a `title` attribute.
 */
import { Marked, type Token, type Tokens } from 'marked';
import DOMPurify from 'dompurify';

const parser = new Marked({ gfm: true, breaks: true, async: false });

const escapeHtml = (value: string) =>
	value
		.replaceAll('&', '&amp;')
		.replaceAll('<', '&lt;')
		.replaceAll('>', '&gt;')
		.replaceAll('"', '&quot;')
		.replaceAll("'", '&#39;');

let hooked = false;

/** Links to other sites open in a new tab, without access to this window. */
function hookLinks() {
	if (hooked) return;
	hooked = true;
	DOMPurify.addHook('afterSanitizeAttributes', (node) => {
		if (node.tagName !== 'A') return;
		const href = node.getAttribute('href') ?? '';
		if (/^https?:\/\//i.test(href) && !href.startsWith(location.origin)) {
			node.setAttribute('target', '_blank');
			node.setAttribute('rel', 'noopener noreferrer');
		}
	});
}

/**
 * Markdown as sanitised HTML. Outside a browser (no DOM to sanitise with) the source comes back
 * escaped, so nothing unsafe is ever returned.
 */
export function renderMarkdown(value: string | null | undefined): string {
	const source = value ?? '';
	if (!source.trim()) return '';
	if (typeof window === 'undefined' || !DOMPurify.isSupported) {
		return `<p>${escapeHtml(source).replace(/\n/g, '<br>')}</p>`;
	}
	hookLinks();
	const html = parser.parse(source) as string;
	return DOMPurify.sanitize(html, { USE_PROFILES: { html: true } });
}

const entities: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'", nbsp: ' ' };

const decode = (value: string) => value.replace(/&(amp|lt|gt|quot|#39|nbsp);/g, (_, name: string) => entities[name]!);

const tidy = (parts: string[]) =>
	parts
		.map((part) => part.trim())
		.filter(Boolean)
		.join('\n')
		.replace(/[ \t]+/g, ' ')
		.replace(/\n{3,}/g, '\n\n')
		.trim();

function inlineText(tokens: Token[] | undefined, fallback: string): string {
	if (!tokens?.length) return decode(fallback.replace(/<[^>]+>/g, ''));
	return tokens.map(tokenText).join('');
}

function tokenText(token: Token): string {
	switch (token.type) {
		case 'space':
		case 'hr':
		case 'code':
			return '';
		case 'br':
			return '\n';
		case 'html':
			return decode(token.raw.replace(/<[^>]+>/g, ''));
		case 'codespan':
		case 'escape':
			return decode((token as Tokens.Codespan).text);
		case 'image':
			return (token as Tokens.Image).text;
		case 'list':
			return tidy((token as Tokens.List).items.map((item) => blockText(item.tokens)));
		case 'table': {
			const table = token as Tokens.Table;
			const cells = [...table.header, ...table.rows.flat()];
			return tidy(cells.map((cell) => inlineText(cell.tokens, cell.text)));
		}
		case 'heading':
		case 'paragraph':
		case 'blockquote':
			return blockText((token as Tokens.Paragraph).tokens);
		default: {
			const generic = token as { tokens?: Token[]; text?: string; raw: string };
			return inlineText(generic.tokens, generic.text ?? generic.raw);
		}
	}
}

function blockText(tokens: Token[] | undefined): string {
	if (!tokens) return '';
	const blocks = new Set(['heading', 'paragraph', 'blockquote', 'list', 'table', 'code', 'hr', 'space']);
	const isBlock = (token: Token) => blocks.has(token.type) || (token.type === 'html' && (token as Tokens.HTML).block);
	if (!tokens.some(isBlock)) return inlineText(tokens, '');
	return tidy(tokens.map(tokenText));
}

/** Markdown reduced to its text: no markup, links as their text, code blocks dropped. */
export function markdownToPlainText(markdown: string | null | undefined): string {
	const input = (markdown ?? '').trim();
	if (!input) return '';
	return blockText(parser.lexer(input));
}
