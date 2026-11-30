<!--
	A Bootstrap Icons glyph by name: `<Icon icon="hdd-rack" margin="right" />`.
	Renders `<i class="bi bi-<name>">`; the icon font comes from the page (Atlas loads Bootstrap
	Icons globally) or from `@atlas-cmdb/ui/icons.css`. Decorative unless it has a `title` or
	`aria-label`.
-->
<script lang="ts" module>
	import type bootstrapIcons from 'bootstrap-icons/font/bootstrap-icons.json';

	/** A Bootstrap Icons name, e.g. `trash` or `hdd-rack`. */
	export type IconName = keyof typeof bootstrapIcons;
	/** Same as `IconName` (the name Atlas core uses). */
	export type Icons = IconName;

	export type IconProps = {
		icon?: IconName | null;
		/** Shown when `icon` is empty. */
		fallback?: IconName;
		/** Adds a 0.5rem margin on that side, e.g. between an icon and a label. */
		margin?: 'left' | 'right' | 'top' | 'bottom';
		color?: string;
		/** Any CSS angle, e.g. `-90deg`; animates when it changes. */
		rotation?: string;
		spin?: boolean;
		style?: string;
		class?: string;
		title?: string;
		'aria-label'?: string;
	};
</script>

<script lang="ts">
	import { styleWith } from './css.js';

	let {
		icon,
		fallback,
		margin,
		color,
		rotation,
		spin = false,
		style = '',
		class: className = '',
		title,
		'aria-label': ariaLabel
	}: IconProps = $props();

	const name = $derived(icon || fallback);
	const labelled = $derived(Boolean(ariaLabel || title));
</script>

<i
	class="atlas-icon bi {name ? `bi-${name}` : ''} {className}"
	class:spin
	style={styleWith(style, {
		[`margin-${margin}`]: margin && '0.5rem',
		color,
		'--atlas-icon-rotation': rotation
	})}
	{title}
	role={labelled ? 'img' : undefined}
	aria-label={labelled ? (ariaLabel ?? title) : undefined}
	aria-hidden={labelled ? undefined : 'true'}
></i>

<style>
	.atlas-icon {
		font-style: normal;
	}

	.atlas-icon::before {
		transform: rotate(var(--atlas-icon-rotation, 0deg));
		transition: transform var(--transition, 0.3s);
	}

	.atlas-icon.spin::before {
		animation: atlas-icon-spin var(--spin-speed, 1.5s) linear infinite;
	}

	@keyframes atlas-icon-spin {
		to {
			transform: rotate(360deg);
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.atlas-icon.spin::before {
			animation-duration: 6s;
		}
	}
</style>
