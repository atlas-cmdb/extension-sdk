<!--
	Shows the toasts pushed with `toasts.push(…)`. Mount one in your extension's root element:

	<Toaster />

	Only the first mounted Toaster renders, so several elements of one extension can each mount
	one. It sits in the top layer, above modals. Position with `--top` / `--right` (4rem / 1rem).
-->
<script lang="ts" module>
	/** Mounted Toasters in mount order; the first one renders. */
	const mounted = $state<number[]>([]);
	let nextClaim = 1;
</script>

<script lang="ts">
	import { untrack } from 'svelte';
	import { flip } from 'svelte/animate';
	import { fly } from 'svelte/transition';
	import Icon, { type IconName } from './Icon.svelte';
	import { toasts as sharedToasts, type Toast, type Toaster } from './toast.js';

	let { toasts = sharedToasts, closeLabel = 'Dismiss' }: { toasts?: Toaster; closeLabel?: string } = $props();

	const claim = nextClaim++;
	let list = $state<Toast[]>([]);
	let layer = $state<HTMLElement>();
	const active = $derived(mounted[0] === claim);

	$effect(() => {
		untrack(() => mounted.push(claim));
		return () =>
			untrack(() => {
				const index = mounted.indexOf(claim);
				if (index >= 0) mounted.splice(index, 1);
			});
	});

	$effect(() => {
		if (!active) return;
		let count = 0;
		return toasts.subscribe((next) => {
			const grew = next.length > count;
			count = next.length;
			list = next;
			// a new toast goes on top of whatever is in the top layer (e.g. an open modal)
			const element = layer;
			if (!element || typeof element.showPopover !== 'function') return;
			if (next.length && (grew || !element.matches(':popover-open'))) {
				if (element.matches(':popover-open')) element.hidePopover();
				element.showPopover();
			}
		});
	});

	function activate(toast: Toast, event: MouseEvent) {
		if (!toast.options.onclick) return;
		if (event.target instanceof Element && event.target.closest('button')) return;
		toast.options.onclick();
		toast.remove();
	}
</script>

{#if active}
	<div class="atlas-toaster" bind:this={layer} popover="manual" role="region" aria-label="Notifications" aria-live="polite">
		{#each list as toast (toast.id)}
			<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
			<div
				class="toast {toast.options.variant}"
				class:clickable={Boolean(toast.options.onclick)}
				role={toast.options.variant === 'danger' || toast.options.variant === 'warning' ? 'alert' : 'status'}
				style={toast.options.style}
				animate:flip={{ duration: 200 }}
				in:fly={{ x: 120, duration: 220 }}
				out:fly={{ x: 120, duration: 180 }}
				onclick={(event) => activate(toast, event)}
			>
				{#if toast.options.icon}
					<span class="toast-icon"><Icon icon={toast.options.icon as IconName} /></span>
				{/if}
				<div class="toast-content">
					{#if toast.title}<strong class="toast-title">{toast.title}</strong>{/if}
					{#if toast.message}<span class="toast-message">{toast.message}</span>{/if}
					{#if toast.options.actions?.length}
						<div class="toast-actions">
							{#each toast.options.actions as action, i (i)}
								<button
									type="button"
									class:primary={action.primary}
									onclick={() => {
										action.onclick();
										toast.remove();
									}}>{action.label}</button
								>
							{/each}
						</div>
					{/if}
				</div>
				{#if toast.options.dismissable}
					<button type="button" class="toast-close" aria-label={closeLabel} title={closeLabel} onclick={toast.remove}>
						<Icon icon="x-lg" />
					</button>
				{/if}
				{#if toast.options.progress && toast.expires_at}
					<span class="toast-progress" style="animation-duration: {toast.options.duration}ms"></span>
				{/if}
			</div>
		{/each}
	</div>
{/if}

<style>
	.atlas-toaster {
		position: fixed;
		inset: auto;
		top: var(--top, 4rem);
		right: var(--right, 1rem);
		bottom: var(--bottom, auto);
		display: flex;
		flex-direction: column;
		gap: 0.5rem;
		width: min(22rem, calc(100vw - 2rem));
		margin: 0;
		padding: 0;
		overflow: visible;
		border: 0;
		background: transparent;
		pointer-events: none;
		z-index: 10000;
	}

	.atlas-toaster:not(:popover-open):empty {
		display: none;
	}

	.toast {
		--_accent: var(--atlas-color-text-muted, var(--color-text-secondary, #59636e));
		position: relative;
		display: flex;
		align-items: flex-start;
		gap: 0.6rem;
		padding: 0.75rem 0.75rem 0.85rem;
		overflow: hidden;
		border: 1px solid var(--atlas-color-border, var(--color-border-primary, #d1d9e0));
		border-left: 3px solid var(--_accent);
		border-radius: var(--atlas-radius-lg, 0.75rem);
		background: var(--atlas-color-surface-raised, var(--color-background-secondary, #f6f8fa));
		color: var(--atlas-color-text, var(--color-text-primary, #1f2328));
		box-shadow: 0 10px 24px rgb(0 0 0 / 0.18);
		font-size: 0.85rem;
		line-height: 1.4;
		pointer-events: auto;
	}

	.toast.clickable {
		cursor: pointer;
	}

	.toast.success {
		--_accent: var(--atlas-color-success, var(--color-success, #1a7f37));
	}
	.toast.info {
		--_accent: var(--atlas-color-info, var(--color-info, #0969da));
	}
	.toast.warning {
		--_accent: var(--atlas-color-warning, var(--color-warning, #bf8700));
	}
	.toast.danger {
		--_accent: var(--atlas-color-danger, var(--color-danger, #d1242f));
	}

	.toast-icon {
		flex: none;
		color: var(--_accent);
		font-size: 1rem;
		line-height: 1.3;
	}

	.toast-content {
		display: flex;
		flex: 1;
		flex-direction: column;
		gap: 0.15rem;
		min-width: 0;
		overflow-wrap: anywhere;
	}

	.toast-title {
		font-weight: 600;
	}

	.toast-message {
		color: var(--atlas-color-text-muted, var(--color-text-secondary, #59636e));
	}

	.toast-title + .toast-message {
		font-size: 0.8rem;
	}

	.toast-actions {
		display: flex;
		flex-wrap: wrap;
		gap: 0.4rem;
		margin-top: 0.4rem;
	}

	.toast-actions button {
		margin: 0;
		padding: 2px 10px;
		border: 1px solid var(--atlas-color-border, var(--color-border-primary, #d1d9e0));
		border-radius: var(--atlas-radius-md, 0.5rem);
		background: var(--atlas-color-surface, var(--color-background-primary, #fff));
		color: inherit;
		font: inherit;
		font-size: 0.8rem;
		cursor: pointer;
	}

	.toast-actions button.primary {
		border-color: transparent;
		background: var(--atlas-color-primary, var(--color-primary, #2f6feb));
		color: var(--atlas-color-primary-contrast, var(--color-primary-contrast, #fff));
	}

	.toast-close {
		display: inline-grid;
		flex: none;
		place-items: center;
		width: 1.5rem;
		height: 1.5rem;
		margin: -0.2rem -0.2rem 0 0;
		padding: 0;
		border: 0;
		border-radius: 50%;
		background: transparent;
		color: var(--atlas-color-text-muted, var(--color-text-secondary, #59636e));
		font-size: 0.75rem;
		cursor: pointer;
	}

	.toast-close:hover {
		background: color-mix(in srgb, currentColor 12%, transparent);
	}

	.toast-progress {
		position: absolute;
		bottom: 0;
		left: 0;
		width: 100%;
		height: 3px;
		background: var(--_accent);
		transform-origin: left;
		animation: atlas-toast-countdown linear forwards;
	}

	@keyframes atlas-toast-countdown {
		from {
			transform: scaleX(1);
		}
		to {
			transform: scaleX(0);
		}
	}
</style>
