<!--
	A native select. `options` are `{ value, label?, selected? }` objects, plain strings or a
	snippet of `<option>`s; `placeholder` adds an empty first option. Usually used through
	`<Input type="select">`.
-->
<script lang="ts" module>
	import type { Snippet } from 'svelte';
	import type { HTMLSelectAttributes } from 'svelte/elements';

	export type SelectOption = { value?: string; id?: string; label?: string; selected?: boolean; disabled?: boolean };

	export type SelectInputProps = Omit<HTMLSelectAttributes, 'value' | 'children' | 'name'> & {
		name?: string | null;
		value?: string | string[] | null;
		element?: HTMLSelectElement | null;
		options?: SelectOption[] | string[] | Snippet;
		placeholder?: string;
		children?: Snippet<[{ element: HTMLSelectElement | null | undefined; value: string | string[] | null | undefined }]>;
	};
	/** Same as `SelectInputProps` (the name Atlas core uses). */
	export type Props = SelectInputProps;
</script>

<script lang="ts">

	// svelte-ignore custom_element_props_identifier
	let {
		name,
		value = $bindable(),
		element = $bindable(),
		options,
		placeholder,
		multiple = false,
		id,
		class: className,
		onchange,
		children,
		...rest
	}: SelectInputProps = $props();

	const selectId = $derived(id ?? (name ? `input-${name}` : undefined));
	const isSelected = (optionValue: string | undefined, flagged?: boolean) =>
		Boolean(flagged) || (Array.isArray(value) ? optionValue !== undefined && value.includes(optionValue) : value === optionValue);

	// Like `bind:value` on a select: an unset value takes the option the select shows.
	$effect(() => {
		if (!element || multiple || placeholder) return;
		if (value === undefined && element.selectedIndex >= 0) value = element.value;
	});

	function change(event: Event & { currentTarget: EventTarget & HTMLSelectElement }) {
		const select = event.currentTarget;
		value = multiple ? Array.from(select.selectedOptions, (option) => option.value) : select.value;
		onchange?.(event);
	}
</script>

<select
	bind:this={element}
	id={selectId}
	name={name ?? undefined}
	class={['form-control', className]}
	{multiple}
	onchange={change}
	{...rest}
>
	{#if typeof options === 'function'}
		{@render options()}
	{:else if options}
		{#if placeholder}
			<option class="placeholder" value="" selected={value === undefined || value === null || value === ''}>{placeholder}</option>
		{/if}
		{#each options as option, i (i)}
			{#if typeof option === 'string'}
				<option value={option} selected={isSelected(option)}>{option}</option>
			{:else}
				<option id={option.id} value={option.value ?? ''} selected={isSelected(option.value, option.selected)} disabled={option.disabled}>
					{option.label ?? option.value}
				</option>
			{/if}
		{/each}
	{/if}
</select>
{@render children?.({ element, value })}
