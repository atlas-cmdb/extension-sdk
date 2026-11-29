<!--
	A textarea; `autoscale` grows it with its content (at least `minRows` rows). Usually used
	through `<Input type="textarea">`.
-->
<script lang="ts" module>
	import type { HTMLTextareaAttributes } from 'svelte/elements';

	export type TextareaInputProps = Omit<HTMLTextareaAttributes, 'name'> & {
		name?: string | null;
		element?: HTMLTextAreaElement;
		autoscale?: boolean;
		minRows?: number;
	};
	/** Same as `TextareaInputProps` (the name Atlas core uses). */
	export type Props = TextareaInputProps;
</script>

<script lang="ts">
	import { tick } from 'svelte';

	// svelte-ignore custom_element_props_identifier
	let {
		name,
		value = $bindable(),
		element = $bindable(),
		autoscale = false,
		minRows = 1,
		rows,
		id,
		class: className,
		...rest
	}: TextareaInputProps = $props();

	const lineCount = $derived(autoscale ? Math.max(minRows, Number(rows ?? minRows)) : rows);

	$effect(() => {
		void value;
		const area = element;
		if (!autoscale || !area) return;
		void tick().then(() => {
			area.style.height = 'auto';
			area.style.height = `${area.scrollHeight + area.offsetHeight - area.clientHeight}px`;
		});
	});
</script>

<textarea
	bind:this={element}
	bind:value
	id={id ?? (name ? `input-${name}` : undefined)}
	name={name ?? undefined}
	class={['form-control', autoscale && 'autoscale', className]}
	rows={lineCount}
	{...rest}
></textarea>

<style>
	.autoscale {
		overflow: hidden;
		resize: none;
	}
</style>
