<!--
	A modal dialog (native `<dialog>`, so it sits in the top layer):

	<Modal bind:show title="Export drawing" description="…" --width="560px">
		…
		{#snippet footer({ close })}<Button onclick={close}>Cancel</Button>{/snippet}
	</Modal>

	Escape, the close button and a click on the backdrop set `show` to false (unless
	`dismissible={false}`); `onclose` runs once it has closed. Size with `--width`, `--height`
	and `--max-width` (or `style`). A bottom sheet on narrow screens.
-->
<script lang="ts" module>
	import type { Snippet } from 'svelte';

	/** Visibility plus payload, as pages often keep them: `let edit = $state<ModalState<{ id?: string }>>({ show: false })`. */
	export type ModalState<T extends Record<string, unknown> = Record<string, unknown>> = { show: boolean } & T;

	export type ModalProps = {
		show?: boolean;
		title?: string | Snippet;
		description?: string | Snippet;
		/** Escape and the backdrop close it (default true). */
		dismissible?: boolean;
		/** Shows the close button (default: `dismissible`). */
		self_dismiss?: boolean;
		/** Accessible name of the close button. */
		closeLabel?: string;
		/** Padding around the content (default true). */
		padding?: boolean;
		/** Where it sits on narrow screens (default bottom). */
		alignVertical?: 'top' | 'center' | 'bottom';
		/** No box: only the content. */
		unstyled?: boolean;
		id?: string;
		class?: string;
		/** Style of the dialog box, e.g. `--width: 520px`. */
		style?: string;
		children?: Snippet;
		header?: Snippet<[{ close: () => void }]>;
		footer?: Snippet<[{ close: () => void }]>;
		onclose?: () => void;
	};

	const CLOSE_MS = 220;
	let openCount = 0;
	let savedOverflow = '';

	/** While a modal is open, the page behind it does not scroll. */
	function lockScroll(doc: Document, lock: boolean) {
		if (lock) {
			if (openCount++ === 0) {
				savedOverflow = doc.documentElement.style.overflow;
				doc.documentElement.style.overflow = 'hidden';
			}
		} else if (openCount > 0 && --openCount === 0) {
			doc.documentElement.style.overflow = savedOverflow;
		}
	}
</script>

<script lang="ts">
	import Icon from './Icon.svelte';
	import { classes } from './css.js';

	let {
		show = $bindable(false),
		title,
		description,
		dismissible = true,
		self_dismiss,
		closeLabel = 'Close',
		padding = true,
		alignVertical = 'bottom',
		unstyled = false,
		id,
		class: className,
		style,
		children,
		header,
		footer,
		onclose
	}: ModalProps = $props();

	const uid = $props.id();
	let dialog = $state<HTMLDialogElement>();
	let rendered = $state(false);
	let entered = $state(false);
	let closing = $state(false);
	let pressedOnBackdrop = false;
	let locked = false;
	let closeTimer: ReturnType<typeof setTimeout> | undefined;

	const closeButton = $derived(self_dismiss ?? dismissible);
	const close = () => {
		show = false;
	};

	function release() {
		if (!locked || !dialog) return;
		locked = false;
		lockScroll(dialog.ownerDocument, false);
	}

	// `show` drives the lifecycle; the dialog stays mounted while its exit animation runs.
	$effect(() => {
		if (show) {
			clearTimeout(closeTimer);
			closing = false;
			rendered = true;
			return;
		}
		if (!rendered) return;
		entered = false;
		closing = true;
		clearTimeout(closeTimer);
		closeTimer = setTimeout(() => {
			if (dialog?.open) dialog.close();
			release();
			rendered = false;
			closing = false;
			onclose?.();
		}, CLOSE_MS);
	});

	$effect(() => {
		const element = dialog;
		if (!element || !show) return;
		if (!element.open) {
			try {
				element.showModal();
			} catch {
				element.setAttribute('open', '');
			}
		}
		if (!locked) {
			locked = true;
			lockScroll(element.ownerDocument, true);
		}
		const view = element.ownerDocument.defaultView ?? window;
		const frame = view.requestAnimationFrame(() => (entered = true));
		return () => view.cancelAnimationFrame(frame);
	});

	$effect(() => () => {
		clearTimeout(closeTimer);
		release();
	});

	function oncancel(event: Event) {
		event.preventDefault();
		if (dismissible) close();
	}

	// A drag that starts inside the box and ends on the backdrop is not a backdrop click.
	function onpointerdown(event: PointerEvent) {
		pressedOnBackdrop = event.target === dialog;
	}

	function onclick(event: MouseEvent) {
		if (dismissible && pressedOnBackdrop && event.target === dialog) close();
		pressedOnBackdrop = false;
	}
</script>

{#if rendered}
	<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
	<dialog
		bind:this={dialog}
		{id}
		class={classes('atlas-modal', `align-${alignVertical}`, className)}
		class:show={entered && !closing}
		class:closing
		aria-labelledby={title ? `${uid}-title` : undefined}
		{oncancel}
		{onpointerdown}
		{onclick}
	>
		<div class="modal-dialog" class:unstyled class:no-padding={!padding} {style}>
			{#if title || header}
				<div class="modal-header">
					{#if title}
						<span class="modal-title" id="{uid}-title">
							{#if typeof title === 'string'}{title}{:else}{@render title()}{/if}
						</span>
					{/if}
					{#if description}
						{#if typeof description === 'string'}
							<span class="modal-description">{description}</span>
						{:else}
							<div class="modal-description">{@render description()}</div>
						{/if}
					{/if}
					{#if header}<div class="modal-header-extra">{@render header({ close })}</div>{/if}
					{#if closeButton}
						<button type="button" class="modal-close" aria-label={closeLabel} title={closeLabel} onclick={close}>
							<Icon icon="x-lg" />
						</button>
					{/if}
				</div>
			{/if}
			{#if children}
				<div class="modal-body">{@render children()}</div>
			{/if}
			{#if footer}
				<div class="modal-footer">{@render footer({ close })}</div>
			{/if}
		</div>
	</dialog>
{/if}

<style>
	.atlas-modal {
		--_radius: 2rem;
		--_bg: var(--bg, var(--atlas-color-surface-raised, var(--color-background-secondary, #f6f8fa)));
		position: fixed;
		inset: 0;
		box-sizing: border-box;
		display: flex;
		align-items: flex-end;
		justify-content: center;
		width: 100vw;
		max-width: none;
		height: 100dvh;
		max-height: none;
		margin: 0;
		padding: 0;
		border: 0;
		background: transparent;
		color: var(--text, var(--atlas-color-text, var(--color-text-primary, #1f2328)));
		overflow: hidden;
	}

	.atlas-modal:not([open]) {
		display: none;
	}

	.atlas-modal::backdrop {
		background: rgb(10 12 16 / 0.45);
		opacity: 0;
		transition: opacity 0.22s ease;
	}

	.atlas-modal.show::backdrop {
		opacity: 1;
	}

	.align-top {
		align-items: flex-start;
	}

	.align-center {
		align-items: center;
	}

	.modal-dialog {
		position: relative;
		box-sizing: border-box;
		display: flex;
		flex-direction: column;
		width: 100%;
		height: var(--height, auto);
		max-height: 90%;
		padding: 0 var(--atlas-space-md, 1rem) var(--atlas-space-md, 1rem);
		overflow: auto;
		border: 1px solid var(--atlas-color-border, var(--color-border-primary, #d1d9e0));
		border-radius: var(--_radius) var(--_radius) 0 0;
		background: var(--_bg);
		box-shadow: var(--modal-shadow, 0 24px 60px rgb(12 15 20 / 0.25));
		opacity: 0;
		transform: translateY(24px);
		transition:
			opacity 0.22s ease,
			transform 0.22s cubic-bezier(0.22, 1, 0.36, 1);
	}

	.align-top .modal-dialog {
		border-radius: 0 0 var(--_radius) var(--_radius);
		transform: translateY(-24px);
	}

	.align-center .modal-dialog {
		border-radius: var(--_radius);
		transform: scale(0.97);
	}

	.show .modal-dialog {
		opacity: 1;
		transform: none;
	}

	.modal-dialog.no-padding {
		padding: 0;
	}

	.modal-dialog.unstyled {
		padding: 0;
		border: 0;
		background: transparent;
		box-shadow: none;
	}

	@media (min-width: 768px) {
		.atlas-modal {
			align-items: center;
			padding: var(--atlas-space-lg, 1.5rem);
		}

		.modal-dialog,
		.align-top .modal-dialog {
			width: var(--width, auto);
			min-width: min(var(--width, 500px), 100%);
			max-width: var(--max-width, calc(100% - 24px));
			border-radius: var(--_radius);
			transform: scale(0.97);
		}

		.show .modal-dialog {
			transform: none;
		}
	}

	.modal-header {
		position: sticky;
		top: 0;
		z-index: 2;
		display: flex;
		flex-direction: column;
		gap: 0.25rem;
		margin: 0 calc(-1 * var(--atlas-space-md, 1rem)) var(--atlas-space-md, 1rem);
		padding: var(--atlas-space-md, 1rem) calc(var(--atlas-space-md, 1rem) + 2.75rem) 0.75rem var(--atlas-space-md, 1rem);
		border-bottom: 1px solid var(--atlas-color-border, var(--color-border-primary, #d1d9e0));
		background: var(--_bg);
	}

	.no-padding .modal-header {
		margin-inline: 0;
	}

	.modal-title {
		font-size: 1.25rem;
		font-weight: 600;
		line-height: 1.3;
	}

	.modal-description {
		color: var(--atlas-color-text-muted, var(--color-text-secondary, #59636e));
		font-size: 0.875rem;
		line-height: 1.45;
	}

	.modal-close {
		position: absolute;
		top: var(--atlas-space-md, 1rem);
		right: var(--atlas-space-md, 1rem);
		display: inline-grid;
		place-items: center;
		width: 2rem;
		height: 2rem;
		margin: 0;
		padding: 0;
		border: 0;
		border-radius: 50%;
		background: transparent;
		color: inherit;
		font: inherit;
		cursor: pointer;
		transition: background-color 0.15s ease;
	}

	.modal-close:hover {
		background: color-mix(in srgb, currentColor 8%, transparent);
	}

	.modal-close:focus-visible {
		outline: 2px solid var(--atlas-color-primary, var(--color-primary, #2f6feb));
		outline-offset: 2px;
	}

	/* The body scrolls between the header and the footer. It reaches the box's edges and the
	   lines above and below, so nothing is cut off beside them. */
	.modal-body {
		flex: 1 1 auto;
		min-height: 0;
		margin-inline: calc(-1 * var(--atlas-space-md, 1rem));
		padding-inline: var(--atlas-space-md, 1rem);
		overflow: auto;
		scrollbar-width: thin;
	}

	.modal-header + .modal-body {
		margin-top: calc(-1 * var(--atlas-space-md, 1rem));
		padding-top: var(--atlas-space-md, 1rem);
	}

	.modal-body:not(:last-child) {
		margin-bottom: calc(-1 * var(--atlas-space-md, 1rem));
		padding-bottom: var(--atlas-space-md, 1rem);
	}

	.no-padding .modal-body,
	.unstyled .modal-body {
		margin: 0;
		padding: 0;
	}

	.modal-header,
	.modal-footer {
		flex: none;
	}

	.modal-footer {
		position: sticky;
		bottom: calc(-1 * var(--atlas-space-md, 1rem));
		z-index: 2;
		margin: var(--atlas-space-md, 1rem) calc(-1 * var(--atlas-space-md, 1rem)) calc(-1 * var(--atlas-space-md, 1rem));
		padding: var(--atlas-space-md, 1rem);
		border-top: 1px solid var(--atlas-color-border, var(--color-border-primary, #d1d9e0));
		background: var(--_bg);
	}

	.no-padding .modal-footer {
		margin: 0;
	}

	@media (prefers-reduced-motion: reduce) {
		.modal-dialog,
		.atlas-modal::backdrop {
			transition: none;
		}
	}
</style>
