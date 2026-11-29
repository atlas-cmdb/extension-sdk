<!--
	A labelled form field of any type:

	<Input type="text" label="Name" name="asset.name" required />
	<Input type="select" label="Rack" options={racks} placeholder="Select a rack" bind:value={rack} />
	<Input type="checkbox" label="Mark as DCIM asset" bind:value={enabled} />
	<Input type="textarea" rows={3} label="Description" name="asset.description" />
	<Input type="file" accept="image/*" name="logo" description="PNG or SVG, max 10 MB" />
	<Input type="hidden" name="asset.id" value={id} />

	Standard input types, `select`, `checkbox` (a switch), `textarea` and `file`. `bind:element`
	gives the control. Other props go to the control (`min`, `placeholder`, `onchange`…).
-->
<script lang="ts" module>
	import type { Snippet } from 'svelte';
	import type { HTMLInputAttributes } from 'svelte/elements';
	import type { SelectInputProps } from './SelectInput.svelte';
	import type { CheckboxInputProps } from './CheckboxInput.svelte';
	import type { TextareaInputProps } from './TextareaInput.svelte';
	import type { FileInputProps } from './FileInput.svelte';

	export type StandardInputType =
		| 'text'
		| 'email'
		| 'password'
		| 'number'
		| 'date'
		| 'datetime-local'
		| 'time'
		| 'month'
		| 'week'
		| 'url'
		| 'tel'
		| 'search'
		| 'color'
		| 'range'
		| 'hidden';

	export type SupportedInputType = StandardInputType | 'select' | 'checkbox' | 'textarea' | 'file';

	export type SharedInputProps = {
		name?: string | null;
		label?: string;
		description?: string | null | Snippet;
		descriptionAsTooltip?: boolean;
		info?: string | null | Snippet;
		wrapperStyle?: string | null;
		block?: boolean;
		readonly?: boolean | null;
		required?: boolean;
	};

	export type StandardInputProps = Omit<HTMLInputAttributes, 'type' | 'children' | 'name' | 'readonly' | 'required'> & {
		type: StandardInputType;
		element?: HTMLInputElement | null;
		children?: Snippet<[{ element: HTMLInputElement | null }]>;
	};

	export type InputProps = SharedInputProps &
		(
			| (Omit<SelectInputProps, keyof SharedInputProps> & { type: 'select' })
			| (Omit<CheckboxInputProps, keyof SharedInputProps> & { type: 'checkbox' })
			| (Omit<TextareaInputProps, keyof SharedInputProps> & { type: 'textarea' })
			| (Omit<FileInputProps, keyof SharedInputProps> & { type: 'file' })
			| StandardInputProps
		);
	/** Same as `InputProps` (the name Atlas core uses). */
	export type Props = InputProps;

	// Phones capitalise the first letter of a field, which turns `jan@` into `Jan@`.
	const EMAIL = { autocapitalize: 'none', autocorrect: 'off', spellcheck: false } as const;
</script>

<script lang="ts">
	import FieldShell from './FieldShell.svelte';
	import SelectInput from './SelectInput.svelte';
	import CheckboxInput from './CheckboxInput.svelte';
	import TextareaInput from './TextareaInput.svelte';
	import FileInput from './FileInput.svelte';

	// svelte-ignore custom_element_props_identifier
	let {
		type,
		name,
		value = $bindable(),
		element = $bindable(),
		label,
		description,
		descriptionAsTooltip = false,
		info,
		wrapperStyle,
		block = false,
		readonly,
		required = false,
		children,
		...rest
	}: InputProps = $props();

	const controlId = $derived(name ? `input-${name}` : undefined);
	// the union is checked at the call site; inside, the control props are passed through
	const control = $derived(rest as Record<string, unknown>);
</script>

{#if type === 'hidden'}
	<input bind:this={() => element as never, (next: HTMLInputElement) => (element = next as never)} type="hidden" name={name ?? undefined} value={value ?? ''} {...control} />
{:else}
	<FieldShell
		{name}
		{type}
		{label}
		{description}
		{descriptionAsTooltip}
		{info}
		{wrapperStyle}
		{block}
		{required}
		{readonly}
		for={controlId}
	>
		{#if type === 'select'}
			<SelectInput
				{name}
				bind:value={() => value as never, (next: never) => (value = next)}
				bind:element={() => element as never, (next: never) => (element = next)}
				{required}
				children={children as never}
				{...control}
			/>
		{:else if type === 'checkbox'}
			<CheckboxInput
				{name}
				bind:value={() => value as never, (next: never) => (value = next)}
				bind:element={() => element as never, (next: never) => (element = next)}
				{required}
				readonly={readonly ?? undefined}
				{...control}
			/>
		{:else if type === 'textarea'}
			<TextareaInput
				{name}
				bind:value={() => value as never, (next: never) => (value = next)}
				bind:element={() => element as never, (next: never) => (element = next)}
				{required}
				readonly={readonly ?? undefined}
				{...control}
			/>
		{:else if type === 'file'}
			<FileInput
				{name}
				bind:value={() => value as never, (next: never) => (value = next)}
				bind:element={() => element as never, (next: never) => (element = next)}
				{required}
				readonly={readonly ?? undefined}
				children={children as never}
				{...control}
			/>
		{:else}
			<input
				bind:this={() => element as never, (next: HTMLInputElement) => (element = next as never)}
				bind:value={() => value as never, (next: never) => (value = next)}
				class="form-control"
				id={controlId}
				{type}
				name={name ?? undefined}
				{required}
				readonly={readonly ?? undefined}
				{...type === 'email' ? EMAIL : {}}
				{...control}
			/>
			{@render (children as StandardInputProps['children'])?.({ element: element as HTMLInputElement | null })}
		{/if}
	</FieldShell>
{/if}
