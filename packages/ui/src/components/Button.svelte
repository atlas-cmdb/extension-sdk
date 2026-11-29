<!--
	A button, or a link styled as one when `href` is set.

	<Button variant="primary" size="sm" onclick={save}><Icon icon="check2" margin="right" />Save</Button>

	Colour overrides: `--text` (label colour), `--bg`, `--padding`.
-->
<script lang="ts" module>
	import type { Snippet } from 'svelte';
	import type { HTMLAnchorAttributes, HTMLButtonAttributes } from 'svelte/elements';

	export type ButtonSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl' | 'xxl';
	export type ButtonVariant =
		| 'default'
		| 'primary'
		| 'secondary'
		| 'success'
		| 'warning'
		| 'danger'
		| 'info'
		| 'transparent';

	export type ButtonProps = Omit<HTMLButtonAttributes, 'children' | 'class'> &
		Pick<HTMLAnchorAttributes, 'href' | 'target' | 'rel' | 'download'> & {
			size?: ButtonSize;
			variant?: ButtonVariant;
			/** No background or border until hovered; keeps the variant's text colour. */
			transparent?: boolean;
			/** A circle (for icon-only buttons). */
			round?: boolean;
			/** Fully rounded ends. */
			pill?: boolean;
			/** Full width (block). */
			block?: boolean;
			/** Full width, flex layout. */
			flex?: boolean;
			/** Full height. */
			fit?: boolean;
			/** `false` removes the padding. */
			padding?: boolean;
			/** Shows a spinner and disables the button. */
			loading?: boolean;
			/** Marks it as the current one (adds the `active` class). */
			active?: boolean;
			justify?: 'flex-start' | 'center' | 'flex-end' | 'space-between' | 'space-around' | 'space-evenly';
			align?: 'flex-start' | 'center' | 'flex-end' | 'stretch' | 'baseline';
			class?: string | null;
			children?: Snippet<[{ hover: boolean }]>;
		};
	/** Same as `ButtonProps` (the name Atlas core uses). */
	export type Props = ButtonProps;
</script>

<script lang="ts">
	import { styleWith } from './css.js';

	// svelte-ignore custom_element_props_identifier
	let {
		size = 'md',
		variant,
		transparent = false,
		round = false,
		pill = false,
		block = false,
		flex = false,
		fit = false,
		padding = true,
		loading = false,
		active = false,
		disabled = false,
		justify,
		align,
		href,
		type,
		class: className,
		style,
		onclick,
		onmouseenter,
		onmouseleave,
		children,
		...rest
	}: ButtonProps = $props();

	let hover = $state(false);

	const actionless = $derived(!href && !onclick && type !== 'submit');
	const classes = $derived(
		[
			'atlas-button',
			size,
			variant && `variant-${variant}`,
			transparent && 'transparent',
			round && 'round',
			pill && 'pill',
			block && 'block',
			flex && 'flex',
			fit && 'fit',
			!padding && 'no-padding',
			loading && 'loading',
			active && 'active',
			actionless && 'no-action',
			className
		]
			.filter(Boolean)
			.join(' ')
	);
</script>

<svelte:element
	this={href ? 'a' : 'button'}
	class={classes}
	href={href && !disabled ? href : undefined}
	type={href ? undefined : (type ?? 'button')}
	disabled={href ? undefined : disabled || loading || undefined}
	aria-disabled={href && disabled ? 'true' : undefined}
	aria-busy={loading || undefined}
	style={styleWith(style, { 'justify-content': justify, 'align-items': align })}
	role={href ? 'link' : undefined}
	tabindex={href && disabled ? -1 : undefined}
	onclick={onclick as never}
	onmouseenter={(event: MouseEvent) => {
		hover = true;
		(onmouseenter as ((e: MouseEvent) => void) | null | undefined)?.(event);
	}}
	onmouseleave={(event: MouseEvent) => {
		hover = false;
		(onmouseleave as ((e: MouseEvent) => void) | null | undefined)?.(event);
	}}
	{...rest}
>
	{#if loading}<span class="spinner" aria-hidden="true"></span>{/if}
	{@render children?.({ hover })}
</svelte:element>

<style>
	.atlas-button {
		/* the variant sets these; `--text` / `--bg` from outside override them */
		--_bg: var(--atlas-color-surface-raised, var(--color-background-secondary, #f6f8fa));
		--_fg: var(--atlas-color-text, var(--color-text-primary, #1f2328));
		--_border: var(--atlas-color-border, var(--color-border-primary, #d1d9e0));
		--_hover-bg: var(--atlas-color-surface-sunken, var(--color-background-tertiary, #eef1f4));
		--_hover-border: var(--_border);
		--_accent: var(--atlas-color-primary, var(--color-primary, #2f6feb));
		/* text colour when transparent */
		--_quiet: var(--atlas-color-text, var(--color-text-primary, #1f2328));

		display: inline-flex;
		align-items: center;
		justify-content: center;
		box-sizing: border-box;
		margin: 0;
		padding: var(--padding, 8px 12px);
		border: var(--border, 1px solid var(--_border));
		border-radius: var(--button-border-radius, var(--atlas-radius-lg, 0.75rem));
		background: var(--bg, var(--_bg));
		color: var(--text, var(--_fg));
		font: inherit;
		font-size: 14px;
		font-weight: 500;
		line-height: 1.2;
		text-decoration: none;
		white-space: nowrap;
		user-select: none;
		cursor: pointer;
		transition:
			background-color 0.15s ease,
			border-color 0.15s ease,
			color 0.15s ease,
			opacity 0.15s ease;
	}

	.atlas-button:hover:not(:disabled, .no-action, [aria-disabled='true']) {
		background: var(--_hover-bg);
		border-color: var(--_hover-border);
		text-decoration: none;
	}

	.atlas-button:focus-visible {
		outline: 2px solid var(--atlas-color-primary, var(--color-primary, #2f6feb));
		outline-offset: 2px;
	}

	.atlas-button.no-action {
		cursor: default;
	}

	.atlas-button:disabled,
	.atlas-button[aria-disabled='true'] {
		opacity: 0.35;
		cursor: not-allowed;
	}

	.atlas-button.loading:disabled {
		opacity: 0.75;
		cursor: progress;
	}

	/* sizes */
	.xs {
		padding: var(--padding, 2px 10px);
		font-size: 12px;
	}
	.sm {
		padding: var(--padding, 6px 12px);
		font-size: 12px;
	}
	.lg {
		padding: var(--padding, 12px 16px);
		font-size: 16px;
	}
	.xl {
		padding: var(--padding, 14px 18px);
		font-size: 18px;
	}
	.xxl {
		padding: var(--padding, 16px 20px);
		font-size: 20px;
	}

	/* variants: primary is solid, the status colours are tinted */
	.variant-primary {
		--_bg: var(--_accent);
		--_fg: var(--atlas-color-primary-contrast, var(--color-primary-contrast, #fff));
		--_border: transparent;
		--_hover-bg: color-mix(
			in srgb,
			var(--_accent) 88%,
			var(--atlas-color-surface, var(--color-background-primary, #fff))
		);
		--_hover-border: transparent;
		--_quiet: color-mix(in srgb, var(--_accent) 72%, var(--atlas-color-text, var(--color-text-primary, #1f2328)));
	}
	.variant-secondary {
		--_accent: var(--atlas-color-secondary, var(--color-secondary, #6e7781));
	}
	.variant-success {
		--_accent: var(--atlas-color-success, var(--color-success, #1a7f37));
	}
	.variant-warning {
		--_accent: var(--atlas-color-warning, var(--color-warning, #bf8700));
	}
	.variant-danger {
		--_accent: var(--atlas-color-danger, var(--color-danger, #d1242f));
	}
	.variant-info {
		--_accent: var(--atlas-color-info, var(--color-info, #0969da));
	}
	.variant-secondary,
	.variant-success,
	.variant-warning,
	.variant-danger,
	.variant-info {
		--_bg: color-mix(in srgb, var(--_accent) 12%, var(--atlas-color-surface, var(--color-background-primary, #fff)));
		--_border: color-mix(in srgb, var(--_accent) 50%, transparent);
		--_hover-bg: color-mix(
			in srgb,
			var(--_accent) 16%,
			var(--atlas-color-surface, var(--color-background-primary, #fff))
		);
		--_hover-border: color-mix(in srgb, var(--_accent) 72%, transparent);
		--_quiet: color-mix(in srgb, var(--_accent) 72%, var(--atlas-color-text, var(--color-text-primary, #1f2328)));
	}
	.variant-danger {
		--_quiet: var(--_accent);
	}

	.transparent,
	.variant-transparent {
		--_bg: transparent;
		--_fg: var(--_quiet);
		--_border: transparent;
		--_hover-bg: color-mix(in srgb, var(--_quiet) 6%, transparent);
		--_hover-border: transparent;
	}

	/* shapes */
	.round {
		aspect-ratio: 1 / 1;
		border-radius: 50%;
	}
	.pill {
		border-radius: 50vw;
	}
	.block {
		display: block;
		width: 100%;
	}
	.flex {
		display: flex;
		width: 100%;
	}
	.fit {
		height: 100%;
	}
	.no-padding {
		padding: 0;
	}

	.spinner {
		display: inline-block;
		width: 1em;
		height: 1em;
		margin-right: 0.5rem;
		border: 2px solid transparent;
		border-top-color: currentColor;
		border-radius: 50%;
		animation: atlas-button-spin 0.9s linear infinite;
	}

	@keyframes atlas-button-spin {
		to {
			transform: rotate(360deg);
		}
	}
</style>
