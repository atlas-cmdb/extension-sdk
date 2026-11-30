<!--
	The page's main action as a floating button at the bottom right:
	`<FloatingActionButton label="Add datacenter" icon="plus-lg" onclick={add} />`.
	A pill with icon and label; a round icon button on narrow screens. It sits in the top layer,
	so no transformed ancestor misplaces it. Several are laid out side by side.
	`--fab-offset-bottom` lifts it above something docked at the bottom.
-->
<script lang="ts" module>
	import type { ButtonProps } from './Button.svelte';
	import type { IconName } from './Icon.svelte';

	export type FloatingActionButtonProps = Omit<ButtonProps, 'children'> & {
		label: string;
		icon?: IconName;
	};

	/** Mounted buttons; each one's right offset is the summed width of those right of it. */
	const mounted = new Set<HTMLElement>();
	const resize = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => restack());

	function restack() {
		const ordered = [...mounted].sort((a, b) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1));
		let offset = 0;
		ordered.reverse().forEach((button, index) => {
			button.style.setProperty('--_fab-offset', `${offset}px`);
			button.style.setProperty('--_fab-index', String(index));
			offset += button.offsetWidth;
		});
	}

	function floating(node: HTMLElement) {
		const button = node.querySelector<HTMLElement>('button, a');
		if (!button) return;
		button.setAttribute('popover', 'manual');
		if (typeof button.showPopover === 'function') button.showPopover();
		mounted.add(button);
		resize?.observe(button);
		restack();
		return {
			destroy() {
				mounted.delete(button);
				resize?.unobserve(button);
				restack();
			}
		};
	}
</script>

<script lang="ts">
	import Button from './Button.svelte';
	import Icon from './Icon.svelte';

	// svelte-ignore custom_element_props_identifier
	let { label, icon = 'plus-lg', variant = 'primary', class: className, ...rest }: FloatingActionButtonProps = $props();
</script>

<span class="fab-host" use:floating>
	<Button {...rest} {variant} class={['atlas-fab', className].filter(Boolean).join(' ')} aria-label={label}>
		<Icon {icon} margin="right" />
		<span class="fab-label">{label}</span>
	</Button>
</span>

<style>
	.fab-host {
		display: contents;
	}

	.fab-host :global(.atlas-fab) {
		position: fixed;
		inset: auto;
		right: calc(2.25rem + env(safe-area-inset-right, 0px) + var(--_fab-offset, 0px) + var(--_fab-index, 0) * 0.75rem);
		bottom: calc(2.25rem + env(safe-area-inset-bottom, 0px) + var(--fab-offset-bottom, 0px));
		height: 3.5rem;
		margin: 0;
		padding-inline: 1.25rem;
		overflow: visible;
		border-radius: 999px;
		box-shadow: 0 0.75rem 1.75rem rgb(0 0 0 / 0.24);
		white-space: nowrap;
		z-index: 40;
	}

	@media (max-width: 767px) {
		.fab-host :global(.atlas-fab) {
			right: calc(1rem + env(safe-area-inset-right, 0px) + var(--_fab-offset, 0px) + var(--_fab-index, 0) * 0.75rem);
			bottom: calc(1rem + env(safe-area-inset-bottom, 0px) + var(--fab-offset-bottom, 0px));
			width: 3.5rem;
			padding: 0;
			border-radius: 50%;
		}

		.fab-host :global(.atlas-fab .atlas-icon) {
			margin-right: 0 !important;
			font-size: 1.15rem;
		}

		.fab-label {
			display: none;
		}
	}
</style>
