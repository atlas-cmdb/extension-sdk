<!--
	Shows its content in place, or in a separate browser window (e.g. on a second monitor) while
	`open` is true:

	<Popout bind:open name="details" title="Details" width={440} height={820} onblocked={…}>
		<Details />
		{#snippet placeholder({ focus, close })}
			<Button onclick={focus}>Show</Button><Button onclick={close}>Bring back</Button>
		{/snippet}
	</Popout>

	The window is same-origin and runs in this page's JavaScript, so the content reads the same
	state as the page; nothing needs syncing. Moving it re-creates the content. Set `open` from a
	click (browsers block pop-ups otherwise; then `onblocked` runs and `open` goes back to false).
	Closing the window, `open = false`, leaving the page or unmounting puts the content back.
	Inside the content, use the scope's `window` for window-level things.
-->
<script lang="ts">
	import { getAllContexts, mount, tick, unmount, untrack, type Snippet } from 'svelte';
	import PopoutContent from './PopoutContent.svelte';
	import { openPopoutWindow, type PopoutScope, type PopoutWindow } from './popout.js';

	type Props = {
		/** Whether the content is in its own window. */
		open?: boolean;
		/** The pop-out window while open (`bind:host`), else null. */
		host?: Window | null;
		title?: string;
		/** One window per name: give each Popout on a page its own. */
		name?: string;
		width?: number;
		height?: number;
		/** Classes for the window's root element (e.g. for CSS variables the content needs). */
		class?: string;
		onblocked?: () => void;
		children: Snippet<[PopoutScope]>;
		/** Shown in place while the content is in its own window. */
		placeholder?: Snippet<[PopoutScope]>;
	};

	let {
		open = $bindable(false),
		host = $bindable(null),
		title = '',
		name = 'popout',
		width = 1000,
		height = 600,
		class: rootClass = '',
		onblocked,
		children,
		placeholder
	}: Props = $props();

	const contexts = getAllContexts();
	let current: PopoutWindow | null = null;
	let instance: Record<string, unknown> | null = null;

	function scopeFor(win: Window | null): PopoutScope {
		return {
			window: win ?? window,
			popped: win !== null,
			focus: () => win?.focus(),
			close: () => (open = false)
		};
	}

	function dock() {
		const popout = current;
		if (!popout) return;
		current = null;
		if (instance) void unmount(instance);
		instance = null;
		host = null;
		popout.close();
	}

	async function popOut() {
		if (current) return;
		const popout = openPopoutWindow({
			name,
			title,
			width,
			height,
			rootClass,
			onclose: () => {
				open = false;
				dock();
			}
		});
		if (!popout) {
			open = false;
			onblocked?.();
			return;
		}
		current = popout;
		host = popout.window;
		await tick(); // the in-place content is gone before it mounts over there
		if (current !== popout) return;
		instance = mount(PopoutContent, {
			target: popout.root,
			props: { content: children, scope: scopeFor(popout.window) },
			context: contexts
		});
	}

	$effect(() => {
		if (open) untrack(() => void popOut());
		else untrack(dock);
	});

	$effect(() => {
		const text = title;
		if (host && !host.closed) host.document.title = text;
	});

	$effect(() => {
		const leave = () => {
			open = false;
			dock();
		};
		window.addEventListener('pagehide', leave);
		return () => {
			window.removeEventListener('pagehide', leave);
			dock();
		};
	});
</script>

{#if host}
	{@render placeholder?.(scopeFor(host))}
{:else}
	{@render children(scopeFor(null))}
{/if}
