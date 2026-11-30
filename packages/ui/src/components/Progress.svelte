<!--
	Progress as a bar, a ring or steps:

	<Progress value={40} />
	<Progress type="steps" value={1} max={1} stepCount={2} />

	Colours: `--bar` (progress), `--bg` (track).
-->
<script lang="ts" module>
	export type ProgressProps = {
		value: number;
		max?: number;
		type?: 'bar' | 'circle' | 'steps';
		/** Number of step dots (`type="steps"`). */
		stepCount?: number;
		/** Bar height (`type="bar"`). */
		barHeight?: string;
		progressColor?: string;
		/** Ring diameter in px (`type="circle"`). */
		size?: number;
		/** Ring stroke width (`type="circle"`). */
		progressWidth?: string;
		'aria-label'?: string;
		class?: string;
	};
</script>

<script lang="ts">
	import { classes, styleWith } from './css.js';

	let {
		value,
		max = 100,
		type = 'bar',
		stepCount = 0,
		barHeight = '15px',
		progressColor,
		size = 200,
		progressWidth = '15px',
		'aria-label': ariaLabel,
		class: className
	}: ProgressProps = $props();

	const fraction = $derived(max > 0 ? Math.min(Math.max(value / max, 0), 1) : 0);
	const radius = $derived(size / 2 - 10);
	const circumference = $derived(2 * Math.PI * radius);
</script>

{#if type === 'circle'}
	<svg
		class={classes('atlas-progress-ring', className)}
		width={size}
		height={size}
		viewBox="0 0 {size} {size}"
		role="progressbar"
		aria-label={ariaLabel}
		aria-valuemin={0}
		aria-valuemax={max}
		aria-valuenow={value}
	>
		<circle class="track" r={radius} cx={size / 2} cy={size / 2} fill="none" stroke-width={progressWidth} />
		<circle
			class="value"
			r={radius}
			cx={size / 2}
			cy={size / 2}
			fill="none"
			stroke-width={progressWidth}
			stroke-linecap="round"
			stroke-dasharray={circumference}
			stroke-dashoffset={circumference * (1 - fraction)}
			style={styleWith('', { stroke: progressColor })}
		/>
	</svg>
{:else if type === 'steps'}
	<div
		class={classes('atlas-progress', 'steps', className)}
		role="progressbar"
		aria-label={ariaLabel}
		aria-valuemin={0}
		aria-valuemax={max}
		aria-valuenow={value}
	>
		<div class="track">
			<div class="bar" style={styleWith('', { width: `${fraction * 100}%`, '--bar': progressColor })}></div>
		</div>
		<div class="dots">
			{#each { length: stepCount } as _, i (i)}
				<span class="dot" class:done={value > i} class:current={value === i}></span>
			{/each}
		</div>
	</div>
{:else}
	<div
		class={classes('atlas-progress', className)}
		style="height: {barHeight}"
		role="progressbar"
		aria-label={ariaLabel}
		aria-valuemin={0}
		aria-valuemax={max}
		aria-valuenow={value}
	>
		<div class="bar" style={styleWith('', { width: `${fraction * 100}%`, '--bar': progressColor })}></div>
	</div>
{/if}

<style>
	.atlas-progress {
		--_bar: var(--bar, var(--atlas-color-primary, var(--color-primary, #2f6feb)));
		--_track: var(--bg, var(--atlas-color-surface-sunken, var(--color-background-tertiary, #eef1f4)));
		position: relative;
		width: 100%;
		overflow: hidden;
		border-radius: 999px;
		background: var(--_track);
	}

	.bar {
		height: 100%;
		border-radius: inherit;
		background: var(--bar, var(--_bar));
		transition: width 0.4s cubic-bezier(0.22, 1, 0.36, 1);
	}

	.steps {
		--_dot: 8px;
		height: calc(var(--_dot) + 8px);
		margin-bottom: var(--atlas-space-md, 1rem);
		overflow: visible;
		border-radius: 0;
		background: transparent;
	}

	.steps .track {
		position: absolute;
		top: 50%;
		left: calc(var(--_dot) / 2);
		right: calc(var(--_dot) / 2);
		height: 4px;
		overflow: hidden;
		border-radius: 999px;
		background: var(--_track);
		transform: translateY(-50%);
	}

	.dots {
		position: absolute;
		inset: 0;
		display: flex;
		align-items: center;
		justify-content: space-between;
	}

	.dot {
		position: relative;
		z-index: 1;
		flex: 0 0 var(--_dot);
		width: var(--_dot);
		height: var(--_dot);
		border-radius: 50%;
		background: var(--_track);
		box-shadow: 0 0 0 1px color-mix(in srgb, var(--atlas-color-border, var(--color-border-primary, #d1d9e0)) 70%, transparent);
		transition:
			transform 0.3s cubic-bezier(0.22, 1, 0.36, 1),
			background-color 0.25s ease;
	}

	.dot.done,
	.dot.current {
		background: var(--_bar);
		box-shadow: none;
	}

	.dot.current {
		transform: scale(1.35);
		box-shadow: 0 0 0 3px color-mix(in srgb, var(--_bar) 25%, transparent);
	}

	.atlas-progress-ring {
		transform: rotate(-90deg);
	}

	.atlas-progress-ring .track {
		stroke: var(--bg, var(--atlas-color-surface-sunken, var(--color-background-tertiary, #eef1f4)));
	}

	.atlas-progress-ring .value {
		stroke: var(--bar, var(--atlas-color-primary, var(--color-primary, #2f6feb)));
		transition: stroke-dashoffset 0.4s ease;
	}
</style>
