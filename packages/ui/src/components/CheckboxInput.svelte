<!--
	A switch (`variant="slider"`, default) or a checkbox (`variant="checkbox"`), with an optional
	label as children:

	<CheckboxInput variant="checkbox" bind:value={options.plan}>Floor plan</CheckboxInput>

	With a `name`, a hidden input carries `true`/`false` (JSON) in forms.
-->
<script lang="ts" module>
	import type { HTMLInputAttributes } from 'svelte/elements';

	export type CheckboxInputProps = Omit<HTMLInputAttributes, 'value' | 'type' | 'name'> & {
		name?: string | null;
		value?: boolean;
		element?: HTMLInputElement;
		variant?: 'slider' | 'checkbox';
	};
	/** Same as `CheckboxInputProps` (the name Atlas core uses). */
	export type Props = CheckboxInputProps;
</script>

<script lang="ts">

	// svelte-ignore custom_element_props_identifier
	let {
		name,
		value = $bindable(),
		element = $bindable(),
		variant = 'slider',
		id,
		class: className,
		children,
		...rest
	}: CheckboxInputProps = $props();

	const inputId = $derived(id ?? (name ? `input-${name}` : undefined));
</script>

<label class={['atlas-checkbox', variant, rest.disabled && 'disabled', className]}>
	<input type="checkbox" id={inputId} bind:checked={value} bind:this={element} {...rest} />
	<span class="control" aria-hidden="true"></span>
	{#if name}<input type="hidden" {name} value={JSON.stringify(Boolean(value))} />{/if}
	{#if children}<span class="label-text">{@render children()}</span>{/if}
</label>

<style>
	.atlas-checkbox {
		--_on: var(--bg-active, var(--atlas-color-primary, var(--color-primary, #2f6feb)));
		--_border: var(--atlas-color-border, var(--color-border-primary, #d1d9e0));
		position: relative;
		display: inline-flex;
		flex-direction: row;
		align-items: center;
		min-width: 0;
		margin: 0;
		color: inherit;
		font: inherit;
		font-weight: inherit;
		cursor: pointer;
	}

	.atlas-checkbox.disabled {
		cursor: not-allowed;
		opacity: 0.6;
	}

	input[type='checkbox'] {
		position: absolute;
		width: 1px;
		height: 1px;
		margin: 0;
		opacity: 0;
		pointer-events: none;
	}

	.control {
		position: relative;
		flex: none;
		box-sizing: border-box;
		transition:
			background-color 0.2s ease,
			border-color 0.2s ease;
	}

	.label-text {
		margin-left: 8px;
		user-select: none;
	}

	/* switch */
	.slider .control {
		width: 2.4rem;
		height: 1.35rem;
		border: 1px solid var(--_border);
		border-radius: 1rem;
		background: var(--bg, var(--atlas-color-surface-sunken, var(--color-background-tertiary, #eef1f4)));
	}

	.slider .control::before {
		content: '';
		position: absolute;
		top: 50%;
		left: 0.15rem;
		width: 1rem;
		height: 1rem;
		border-radius: 50%;
		background: var(--atlas-color-text-muted, var(--color-text-secondary, #59636e));
		transform: translateY(-50%);
		transition:
			left 0.2s ease,
			background-color 0.2s ease;
	}

	.slider input:checked + .control {
		border-color: var(--_on);
		background: var(--_on);
	}

	.slider input:checked + .control::before {
		left: calc(100% - 1rem - 0.15rem);
		background: #fff;
	}

	/* checkbox */
	.checkbox .control {
		width: 20px;
		height: 20px;
		border: 1px solid var(--_border);
		border-radius: 6px;
		background: var(--atlas-color-surface, var(--color-background-primary, #fff));
	}

	.checkbox:not(.disabled):hover .control {
		border-color: var(--_on);
	}

	.checkbox .control::after {
		content: '';
		position: absolute;
		top: 2px;
		left: 6px;
		display: none;
		width: 6px;
		height: 10px;
		border: solid #fff;
		border-width: 0 2px 2px 0;
		transform: rotate(45deg);
	}

	.checkbox input:checked + .control {
		border-color: var(--_on);
		background: var(--_on);
	}

	.checkbox input:checked + .control::after {
		display: block;
	}

	input:focus-visible + .control {
		outline: 2px solid var(--atlas-color-primary, var(--color-primary, #2f6feb));
		outline-offset: 2px;
	}
</style>
