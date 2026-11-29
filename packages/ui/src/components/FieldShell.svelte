<!--
	The frame of a form field: label (with "(*)" when required), description (or an info icon
	with the description as a tooltip), the control (children) and an info line. `Input` uses it;
	use it directly for custom controls. Controls with the `form-control` class inside get the
	standard input look.

	<FieldShell name="color" type="color" label="Colour" description="Leave empty for automatic">
		<input class="form-control" id="input-color" … />
	</FieldShell>
-->
<script lang="ts" module>
	import type { Snippet } from 'svelte';

	export type FieldShellProps = {
		name?: string | null;
		/** The control's type; `checkbox` lays the label beside the control. */
		type: string;
		label?: string;
		description?: string | null | Snippet;
		/** Show the description in a tooltip on an info icon. */
		descriptionAsTooltip?: boolean;
		/** A note below the control. */
		info?: string | null | Snippet;
		/** The id the label points at (default `input-<name>`). */
		for?: string;
		wrapperStyle?: string | null;
		block?: boolean;
		required?: boolean;
		readonly?: boolean | null;
		children?: Snippet;
	};
</script>

<script lang="ts">
	import Icon from './Icon.svelte';
	import Tooltip from './Tooltip.svelte';
	import { classes } from './css.js';

	let {
		name,
		type,
		label,
		description,
		descriptionAsTooltip = false,
		info,
		for: forId,
		wrapperStyle,
		block = false,
		required = false,
		readonly = false,
		children
	}: FieldShellProps = $props();

	let root = $state<HTMLElement>();
	let inFlexRow = $state(false);

	// Stacked fields are spaced with a bottom margin; in a flex row the row's gap spaces them.
	$effect(() => {
		const parent = root?.parentElement;
		if (!parent) return;
		const style = getComputedStyle(parent);
		inFlexRow = /flex/.test(style.display) && style.flexDirection.startsWith('row');
	});

	const target = $derived(forId ?? (name ? `input-${name}` : undefined));
</script>

<div
	bind:this={root}
	class={classes('form-input', block && 'block', type === 'checkbox' && 'is-checkbox', inFlexRow && 'in-flex-row')}
	style={wrapperStyle}
>
	{#if label || (description && descriptionAsTooltip)}
		<div class="field-heading">
			{#if label}
				<label for={target}>{label}{required && !readonly ? ' (*)' : ''}</label>
			{/if}
			{#if description && descriptionAsTooltip}
				<Tooltip>
					<Icon icon="info-circle" aria-label="More information" />
					{#snippet text()}
						<span class="tooltip-text">
							{#if typeof description === 'string'}{description}{:else}{@render description()}{/if}
						</span>
					{/snippet}
				</Tooltip>
			{/if}
		</div>
	{/if}

	{#if description && !descriptionAsTooltip}
		<div class="description">
			{#if typeof description === 'string'}{description}{:else}{@render description()}{/if}
		</div>
	{/if}

	{@render children?.()}

	{#if info}
		{#if typeof info === 'string'}
			<p class="info"><Icon icon="info-circle" margin="right" />{info}</p>
		{:else}
			{@render info()}
		{/if}
	{/if}
</div>

<style>
	.form-input {
		min-width: 0;
		color: var(--atlas-color-text, var(--color-text-primary, #1f2328));
	}

	.form-input:not(:last-child) {
		margin-bottom: var(--mb, var(--atlas-space-md, 1rem));
	}

	.form-input.in-flex-row:not(:last-child) {
		margin-bottom: 0;
	}

	.form-input.block {
		width: 100%;
	}

	.field-heading {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.5rem;
		min-width: 0;
		margin-bottom: 0.25rem;
	}

	label {
		display: block;
		margin: 0;
		font-size: 0.75rem;
		font-weight: 600;
		line-height: 1.4;
	}

	.description {
		min-width: 0;
		margin-bottom: 0.5rem;
		color: var(--atlas-color-text-muted, var(--color-text-secondary, #59636e));
		font-size: 0.75rem;
		line-height: 1.4;
	}

	.tooltip-text {
		display: block;
		max-width: 250px;
		font-size: small;
		white-space: normal;
	}

	.info {
		margin: 0.5rem 0 0;
		color: var(--atlas-color-text-muted, var(--color-text-secondary, #59636e));
		font-size: 0.75rem;
	}

	/* checkbox: control on the left, label and description beside it */
	.is-checkbox {
		display: grid;
		grid-template-columns: max-content minmax(0, 1fr);
		align-items: start;
		column-gap: 1rem;
	}

	.is-checkbox .field-heading,
	.is-checkbox .description {
		grid-column: 2;
		margin-bottom: 0;
	}

	.is-checkbox label {
		overflow-wrap: anywhere;
	}

	.is-checkbox > :global(.atlas-checkbox) {
		grid-column: 1;
		grid-row: 1 / span 2;
		align-self: center;
	}

	/* the standard control look, for Input's controls and custom ones */
	.form-input :global(.form-control) {
		display: block;
		box-sizing: border-box;
		flex: 1;
		width: 100%;
		min-height: 34px;
		margin: 0;
		padding: var(--padding, 0.375rem 0.75rem);
		border: var(--border, 1px solid var(--atlas-color-border, var(--color-border-primary, #d1d9e0)));
		border-radius: var(--border-radius, var(--atlas-radius-md, 0.5rem));
		background-color: var(--bg, var(--atlas-color-surface, var(--color-background-primary, #fff)));
		background-clip: padding-box;
		color: inherit;
		font: inherit;
		font-weight: normal;
		outline: none;
		transition:
			border-color 0.15s ease,
			box-shadow 0.15s ease;
	}

	.form-input :global(.form-control:focus-visible) {
		border-color: color-mix(
			in srgb,
			var(--atlas-color-primary, var(--color-primary, #2f6feb)) 60%,
			var(--atlas-color-border, var(--color-border-primary, #d1d9e0))
		);
		box-shadow: 0 0 0 2px color-mix(in srgb, var(--atlas-color-primary, var(--color-primary, #2f6feb)) 25%, transparent);
	}

	.form-input :global(.form-control:disabled) {
		opacity: 0.6;
		cursor: not-allowed;
	}

	.form-input :global(.form-control.is-invalid),
	.form-input :global(.form-control[aria-invalid='true']) {
		border-color: var(--atlas-color-danger, var(--color-danger, #d1242f));
	}

	.form-input :global(select.form-control) {
		appearance: auto;
		cursor: pointer;
	}

	.form-input :global(textarea.form-control) {
		resize: vertical;
	}
</style>
