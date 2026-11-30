<!-- Internal to Popout: what is mounted in the pop-out window. -->
<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { PopoutScope } from './popout.js';

	let { content, scope }: { content: Snippet<[PopoutScope]>; scope: PopoutScope } = $props();
</script>

{@render content(scope)}
