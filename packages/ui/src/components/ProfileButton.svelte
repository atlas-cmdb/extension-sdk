<!--
	A person: picture, name and an optional subtitle, with their e-mail in a tooltip.

	<ProfileButton profile={asset.updated_by_user}>
		{#snippet subtitle()}Updated {when}{/snippet}
	</ProfileButton>

	Renders nothing without a profile. Text colour via `--text`.
-->
<script lang="ts" module>
	import type { Snippet } from 'svelte';
	import type { HTMLButtonAttributes } from 'svelte/elements';

	export type Profile = {
		given_name: string;
		family_name: string;
		email?: string | null;
		profile_picture?: string | null;
	};

	export type ProfileButtonProps = Omit<HTMLButtonAttributes, 'children'> & {
		profile: Profile | null | undefined;
		subtitle?: Snippet;
		/** Replaces the e-mail in the tooltip. */
		tooltip?: Snippet;
		/** What to show (default all three). */
		elements?: ('name' | 'profile_picture' | 'tooltip')[];
		imageStyle?: string;
	};
</script>

<script lang="ts">
	import Icon from './Icon.svelte';
	import Tooltip from './Tooltip.svelte';

	// svelte-ignore custom_element_props_identifier
	let {
		profile,
		subtitle,
		tooltip,
		elements = ['name', 'profile_picture', 'tooltip'],
		imageStyle,
		class: className,
		...rest
	}: ProfileButtonProps = $props();

	let broken = $state(false);
	const initials = $derived(
		profile ? `${profile.given_name?.[0] ?? ''}${profile.family_name?.[0] ?? ''}`.toUpperCase() : ''
	);
	const hasTooltip = $derived(elements.includes('tooltip') && Boolean(tooltip || profile?.email));
</script>

{#snippet button()}
	{#if profile}
		<button type="button" class={['profile-button', className]} {...rest}>
			{#if elements.includes('profile_picture')}
				<span class="picture" style={imageStyle}>
					{#if profile.profile_picture && !broken}
						<img src={profile.profile_picture} alt="" referrerpolicy="no-referrer" onerror={() => (broken = true)} />
					{:else if initials}
						{initials}
					{:else}
						<Icon icon="person-fill" />
					{/if}
				</span>
			{/if}
			{#if elements.includes('name')}
				<span class="text">
					<span class="name">{profile.given_name} {profile.family_name}</span>
					{#if subtitle}<span class="subtitle">{@render subtitle()}</span>{/if}
				</span>
			{/if}
		</button>
	{/if}
{/snippet}

{#if hasTooltip}
	<Tooltip>
		{#snippet text()}
			{#if tooltip}
				{@render tooltip()}
			{:else if profile?.email}
				<Icon icon="envelope-fill" margin="right" /><a href="mailto:{profile.email}">{profile.email}</a>
			{/if}
		{/snippet}
		{@render button()}
	</Tooltip>
{:else}
	{@render button()}
{/if}

<style>
	.profile-button {
		display: inline-flex;
		align-items: center;
		gap: 0.6rem;
		margin: 0;
		padding: 0.25rem 0.5rem 0.25rem 0.25rem;
		border: 0;
		border-radius: var(--atlas-radius-lg, 0.75rem);
		background: transparent;
		color: var(--text, var(--atlas-color-text, var(--color-text-primary, #1f2328)));
		font: inherit;
		text-align: left;
		cursor: default;
	}

	.picture {
		display: inline-grid;
		flex: none;
		place-items: center;
		width: 2rem;
		height: 2rem;
		overflow: hidden;
		border-radius: 50%;
		background: var(--atlas-color-surface-sunken, var(--color-background-tertiary, #eef1f4));
		color: var(--atlas-color-text-muted, var(--color-text-secondary, #59636e));
		font-size: 0.75rem;
		font-weight: 600;
	}

	.picture img {
		width: 100%;
		height: 100%;
		object-fit: cover;
	}

	.text {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		min-width: 0;
	}

	.name {
		font-size: 0.85rem;
		font-weight: 500;
	}

	.subtitle {
		font-size: 0.75rem;
		opacity: 0.85;
	}

	a {
		color: inherit;
	}
</style>
