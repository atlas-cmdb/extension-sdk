<!--
	A file picker with a drop zone; the files stay on a real `<input type="file">`, so a form
	posts them. `bind:value` is the chosen `File[]`; `onupload(files)` runs on every change.
	Usually used through `<Input type="file">`.
-->
<script lang="ts" module>
	import type { Snippet } from 'svelte';
	import type { HTMLInputAttributes } from 'svelte/elements';

	export type FileInputProps = Omit<HTMLInputAttributes, 'value' | 'type' | 'children' | 'name'> & {
		name?: string | null;
		value?: File[];
		element?: HTMLInputElement;
		/** Lists the chosen files below the drop zone (default true). */
		showUploadList?: boolean;
		onupload?: ((files: File[]) => unknown) | null;
		/** Replaces the drop zone's text. */
		children?: Snippet<[{ element: HTMLInputElement | undefined }]>;
	};
	/** Same as `FileInputProps` (the name Atlas core uses). */
	export type Props = FileInputProps;

	const formatSize = (bytes: number) =>
		bytes < 1024 ? `${bytes} B` : bytes < 1024 ** 2 ? `${(bytes / 1024).toFixed(0)} KB` : `${(bytes / 1024 ** 2).toFixed(1)} MB`;
</script>

<script lang="ts">
	import Icon from './Icon.svelte';

	// svelte-ignore custom_element_props_identifier
	let {
		name,
		value = $bindable(),
		element = $bindable(),
		showUploadList = true,
		onupload,
		multiple = false,
		disabled = false,
		id,
		class: className,
		onchange,
		children,
		...rest
	}: FileInputProps = $props();

	let dragging = $state(false);
	const files = $derived(Array.isArray(value) ? value : []);
	const inputId = $derived(id ?? (name ? `input-${name}` : undefined));

	/** Put `next` on the input (so forms post them) and report the change. */
	function setFiles(next: File[], notify: boolean) {
		value = next;
		if (element) {
			const transfer = new DataTransfer();
			for (const file of next) transfer.items.add(file);
			element.files = transfer.files;
			if (!next.length) element.value = '';
		}
		onupload?.(next);
		if (notify) {
			element?.dispatchEvent(new Event('input', { bubbles: true }));
			element?.dispatchEvent(new Event('change', { bubbles: true }));
		}
	}

	/** New files replace same-named ones; without `multiple` the last file wins. */
	function merge(added: File[]): File[] {
		if (!multiple) return added.slice(-1);
		const byName = new Map(files.map((file) => [file.name, file]));
		for (const file of added) byName.set(file.name, file);
		return [...byName.values()];
	}

	function picked(event: Event & { currentTarget: EventTarget & HTMLInputElement }) {
		const chosen = Array.from(event.currentTarget.files ?? []);
		value = multiple ? merge(chosen) : chosen;
		if (multiple && element) {
			const transfer = new DataTransfer();
			for (const file of value) transfer.items.add(file);
			element.files = transfer.files;
		}
		onupload?.(value);
		onchange?.(event);
	}

	function drop(event: DragEvent) {
		event.preventDefault();
		dragging = false;
		if (disabled || rest.readonly) return;
		const dropped = Array.from(event.dataTransfer?.files ?? []);
		if (dropped.length) setFiles(merge(dropped), true);
	}

	function remove(index: number) {
		setFiles(files.toSpliced(index, 1), true);
	}
</script>

<div class={['atlas-file', className]}>
	<label
		class="drop-zone"
		class:dragging
		class:disabled
		ondragover={(event) => {
			event.preventDefault();
			if (!disabled) dragging = true;
		}}
		ondragleave={() => (dragging = false)}
		ondrop={drop}
	>
		<input
			bind:this={element}
			type="file"
			id={inputId}
			name={name ?? undefined}
			{multiple}
			{disabled}
			onchange={picked}
			{...rest}
		/>
		{#if children}
			{@render children({ element })}
		{:else}
			<Icon icon="cloud-arrow-up" />
			<span>{multiple ? 'Choose files' : 'Choose a file'} <span class="muted">or drop {multiple ? 'them' : 'it'} here</span></span>
		{/if}
	</label>
	{#if showUploadList && files.length}
		<ul class="files">
			{#each files as file, index (file.name + index)}
				<li>
					<Icon icon="file-earmark" />
					<span class="file-name" title={file.name}>{file.name}</span>
					<span class="muted">{formatSize(file.size)}</span>
					<button type="button" class="remove" aria-label="Remove {file.name}" title="Remove" {disabled} onclick={() => remove(index)}>
						<Icon icon="x-lg" />
					</button>
				</li>
			{/each}
		</ul>
	{/if}
</div>

<style>
	.atlas-file {
		display: flex;
		flex-direction: column;
		gap: 0.5rem;
		min-width: 0;
	}

	.drop-zone {
		position: relative;
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 0.5rem;
		min-height: 3.25rem;
		padding: 0.75rem 1rem;
		border: 1px dashed var(--atlas-color-border, var(--color-border-primary, #d1d9e0));
		border-radius: var(--atlas-radius-md, 0.5rem);
		background: var(--atlas-color-surface, var(--color-background-primary, #fff));
		color: var(--atlas-color-text, var(--color-text-primary, #1f2328));
		font-size: 0.85rem;
		text-align: center;
		cursor: pointer;
		transition:
			border-color 0.15s ease,
			background-color 0.15s ease;
	}

	.drop-zone:hover,
	.drop-zone.dragging {
		border-color: var(--atlas-color-primary, var(--color-primary, #2f6feb));
		background: color-mix(
			in srgb,
			var(--atlas-color-primary, var(--color-primary, #2f6feb)) 6%,
			var(--atlas-color-surface, var(--color-background-primary, #fff))
		);
	}

	.drop-zone:focus-within {
		outline: 2px solid var(--atlas-color-primary, var(--color-primary, #2f6feb));
		outline-offset: 2px;
	}

	.drop-zone.disabled {
		opacity: 0.6;
		cursor: not-allowed;
	}

	input[type='file'] {
		position: absolute;
		width: 1px;
		height: 1px;
		opacity: 0;
		pointer-events: none;
	}

	.muted {
		color: var(--atlas-color-text-muted, var(--color-text-secondary, #59636e));
	}

	.files {
		display: flex;
		flex-direction: column;
		gap: 0.25rem;
		margin: 0;
		padding: 0;
		list-style: none;
		font-size: 0.8rem;
	}

	.files li {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		min-width: 0;
		padding: 0.25rem 0.5rem;
		border-radius: var(--atlas-radius-sm, 0.375rem);
		background: var(--atlas-color-surface-sunken, var(--color-background-tertiary, #eef1f4));
	}

	.file-name {
		flex: 1;
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.remove {
		display: inline-grid;
		place-items: center;
		width: 1.5rem;
		height: 1.5rem;
		margin: 0;
		padding: 0;
		border: 0;
		border-radius: 50%;
		background: transparent;
		color: inherit;
		cursor: pointer;
	}

	.remove:hover {
		background: color-mix(in srgb, currentColor 10%, transparent);
	}
</style>
