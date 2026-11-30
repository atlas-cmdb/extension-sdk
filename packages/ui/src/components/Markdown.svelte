<!--
	Markdown as HTML (GitHub flavour, line breaks kept), sanitised with DOMPurify:
	`<Markdown value={asset.description} />`. The wrapper has the `markdown` class.
-->
<script lang="ts">
	import { renderMarkdown } from './markdown.js';

	let { value = '', class: className }: { value?: string | null; class?: string } = $props();

	const html = $derived(renderMarkdown(value));
</script>

<div class={['markdown', className]}>
	<!-- sanitised by DOMPurify in renderMarkdown -->
	{@html html}
</div>

<style>
	.markdown {
		min-width: 0;
		overflow-wrap: anywhere;
		line-height: 1.6;
	}

	.markdown > :global(:first-child) {
		margin-top: 0;
	}

	.markdown > :global(:last-child) {
		margin-bottom: 0;
	}

	.markdown :global(p),
	.markdown :global(ul),
	.markdown :global(ol),
	.markdown :global(blockquote),
	.markdown :global(pre),
	.markdown :global(table) {
		margin: 0 0 0.6em;
	}

	.markdown :global(h1),
	.markdown :global(h2),
	.markdown :global(h3),
	.markdown :global(h4),
	.markdown :global(h5),
	.markdown :global(h6) {
		margin: 0.8em 0 0.4em;
		font-weight: 600;
		line-height: 1.3;
	}

	.markdown :global(h1) {
		font-size: 1.4em;
	}
	.markdown :global(h2) {
		font-size: 1.25em;
	}
	.markdown :global(h3) {
		font-size: 1.1em;
	}
	.markdown :global(h4),
	.markdown :global(h5),
	.markdown :global(h6) {
		font-size: 1em;
	}

	.markdown :global(ul),
	.markdown :global(ol) {
		padding-left: 1.4em;
	}

	.markdown :global(a) {
		color: var(--atlas-color-primary, var(--color-primary, #2f6feb));
		text-decoration: underline;
		text-underline-offset: 2px;
	}

	.markdown :global(blockquote) {
		padding-left: 0.8em;
		border-left: 3px solid var(--atlas-color-border, var(--color-border-primary, #d1d9e0));
		color: var(--atlas-color-text-muted, var(--color-text-secondary, #59636e));
	}

	.markdown :global(code) {
		padding: 0.1em 0.35em;
		border-radius: var(--atlas-radius-sm, 0.375rem);
		background: var(--atlas-color-surface-sunken, var(--color-background-tertiary, #eef1f4));
		font-family: var(--atlas-font-code, ui-monospace, SFMono-Regular, Menlo, Consolas, monospace);
		font-size: 0.85em;
	}

	.markdown :global(pre) {
		padding: 0.6em 0.8em;
		overflow: auto;
		border-radius: var(--atlas-radius-md, 0.5rem);
		background: var(--atlas-color-surface-sunken, var(--color-background-tertiary, #eef1f4));
	}

	.markdown :global(pre code) {
		padding: 0;
		background: none;
	}

	.markdown :global(table) {
		border-collapse: collapse;
	}

	.markdown :global(th),
	.markdown :global(td) {
		padding: 0.3em 0.6em;
		border: 1px solid var(--atlas-color-border, var(--color-border-primary, #d1d9e0));
	}

	.markdown :global(img) {
		max-width: 100%;
		height: auto;
	}

	.markdown :global(hr) {
		margin: 0.8em 0;
		border: 0;
		border-top: 1px solid var(--atlas-color-border, var(--color-border-primary, #d1d9e0));
	}
</style>
