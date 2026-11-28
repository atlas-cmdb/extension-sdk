import { z } from 'zod';

/** Widget sizes on the organisation home page. */
export const WIDGET_SIZES = ['1x1', '2x1', '2x2'] as const;

/** Organisation permissions a contribution or function can require. */
export const ORGANIZATION_PERMISSIONS = [
	'organization:view',
	'content:edit',
	'content:delete-request',
	'content:delete-review',
	'organization:manage'
] as const;

/**
 * Manifest of an Atlas extension package (`atlas-extension.json` inside an `.atlasx`).
 * Kept identical to the schema Atlas validates uploads with; Atlas is the authority.
 */

/** Extension API version this Atlas build implements; manifests declare a range (`atlasApi`). */
export const ATLAS_EXTENSION_API = '1.0.0';

/**
 * Core API scopes an external extension may request in v1. Calendar and file scopes are left
 * out until extension principals can own calendar events and files.
 */
export const EXTENSION_CORE_SCOPES = [
	'organization:read',
	'category:read',
	'asset:read',
	'asset:write',
	'relation:read',
	'relation:write',
	'note:read',
	'note:write',
	'history:read'
] as const;

/** `net:host:<host>:<port>`: a host the extension's container may reach through the egress proxy. */
export const NET_HOST_SCOPE =
	/^net:host:([a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)*):(\d{1,5})$/;

/**
 * Agent actions an extension may run as `agent:<action>` through the Atlas agent (catalog v1),
 * and `agent:credentials` to use the organisation's agent credentials in those jobs.
 */
export const AGENT_ACTION_NAMES = [
	'net.ping',
	'net.tcp_probe',
	'net.arp_table',
	'dns.lookup',
	'snmp.get',
	'snmp.walk',
	'http.request',
	'redfish.get'
] as const;
export type AgentActionName = (typeof AGENT_ACTION_NAMES)[number];
export const AGENT_CREDENTIALS_SCOPE = 'agent:credentials';

export function isAgentScope(value: string): boolean {
	return (
		value === AGENT_CREDENTIALS_SCOPE ||
		(value.startsWith('agent:') &&
			(AGENT_ACTION_NAMES as readonly string[]).includes(value.slice('agent:'.length)))
	);
}

const id = z
	.string()
	.min(2)
	.max(48)
	.regex(/^[a-z][a-z0-9]*(-[a-z0-9]+)*$/, 'lowercase letters, digits and dashes');
const name = z.string().min(1).max(80);
const semverVersion = z
	.string()
	.regex(/^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/, 'semantic version, e.g. 1.2.0');
const icon = z.string().max(64).optional();
const permission = z.enum(ORGANIZATION_PERMISSIONS).optional();
const element = z.string().regex(/^[a-z][a-z0-9]*(-[a-z0-9]+)+$/, 'custom-element tag');
const fnName = z.string().regex(/^[a-zA-Z][a-zA-Z0-9_-]{0,63}$/);
const pagePath = z
	.string()
	.max(200)
	.regex(/^([a-z0-9-]+|\[[a-z_][a-z0-9_]*\])(\/([a-z0-9-]+|\[[a-z_][a-z0-9_]*\]))*$/);

const scope = z
	.string()
	.refine(
		(value) =>
			(EXTENSION_CORE_SCOPES as readonly string[]).includes(value) ||
			isNetHostScope(value) ||
			isAgentScope(value),
		{ message: 'unknown or not allowed scope' }
	);

export function isNetHostScope(value: string): boolean {
	const match = NET_HOST_SCOPE.exec(value);
	return !!match && Number(match[5]) > 0 && Number(match[5]) <= 65535;
}

const setting = z.object({
	name: z.string().regex(/^[a-z][a-z0-9-]{0,63}$/),
	label: name,
	type: z.enum(['text', 'secret', 'number', 'boolean', 'select', 'category']),
	description: z.string().max(400).optional(),
	required: z.boolean().optional(),
	options: z
		.array(z.object({ value: z.string(), label: z.string() }))
		.max(100)
		.optional()
});

const contributes = z
	.object({
		navigation: z
			.array(
				z.object({
					id,
					label: name,
					icon,
					page: pagePath,
					order: z.number().int().min(0).max(1000).optional(),
					permission
				})
			)
			.max(10)
			.optional(),
		pages: z
			.array(
				z.object({
					path: pagePath,
					title: name,
					element,
					load: fnName.optional(),
					permission
				})
			)
			.max(20)
			.optional(),
		assetTabs: z
			.array(z.object({ id, label: name, icon, element, permission }))
			.max(10)
			.optional(),
		widgets: z
			.array(
				z.object({
					id,
					title: name,
					element,
					sizes: z.array(z.enum(WIDGET_SIZES)).min(1),
					defaultSize: z.enum(WIDGET_SIZES).optional(),
					permission
				})
			)
			.max(10)
			.optional(),
		settingsPanel: z.object({ element }).optional()
	})
	.strict();

export const extensionManifestSchema = z
	.object({
		id,
		name,
		version: semverVersion,
		publisher: id,
		description: z.string().max(500).optional(),
		icon,
		homepage: z.url().optional(),
		atlasApi: z.string().min(1).max(40),
		/** OCI image of the server part, pinned by digest. Optional for UI-only packages. */
		image: z
			.string()
			.regex(/^[a-z0-9][a-z0-9._\-/:]*@sha256:[a-f0-9]{64}$/, 'image pinned by @sha256 digest')
			.optional(),
		scopes: z.array(scope).max(50).default([]),
		settings: z.array(setting).max(30).default([]),
		storage: z
			.object({
				collections: z
					.record(
						z.string().regex(/^[a-z][a-z0-9_-]{0,63}$/),
						z.object({ indexes: z.array(z.string()).max(5).optional() })
					)
					.default({})
			})
			.default({ collections: {} }),
		functions: z
			.array(z.object({ name: fnName, permission }))
			.max(50)
			.default([]),
		/** lifecycle hooks the server part handles: install, upgrade, uninstall */
		lifecycle: z
			.array(z.enum(['install', 'upgrade', 'uninstall']))
			.max(3)
			.default([]),
		/**
		 * `per-organization`: Atlas runs one container per organisation instead of one shared by
		 * all, for server parts that keep tenant data in memory.
		 */
		runtime: z
			.object({ isolation: z.enum(['shared', 'per-organization']).default('shared') })
			.strict()
			.default({ isolation: 'shared' }),
		contributes: contributes.default({})
	})
	.strict();

export type ExtensionManifest = z.infer<typeof extensionManifestSchema>;

export type ManifestCheck =
	{ ok: true; manifest: ExtensionManifest } | { ok: false; errors: string[] };

/**
 * Parse and validate a manifest, including the rules zod cannot express locally: element tags
 * carry the package prefix, page `load` and functions exist, navigation targets a page, the
 * server image is present when functions are declared, and the API range matches this build.
 */
export function checkManifest(
	raw: unknown,
	options: { satisfiesApi?: (range: string) => boolean } = {}
): ManifestCheck {
	const parsed = extensionManifestSchema.safeParse(raw);
	if (!parsed.success)
		return {
			ok: false,
			errors: parsed.error.issues.map(
				(issue) => `${issue.path.join('.') || 'manifest'}: ${issue.message}`
			)
		};
	const manifest = parsed.data;
	const errors: string[] = [];
	const prefix = `${manifest.id}-`;
	const { contributes: c } = manifest;
	const elements = [
		...(c.pages ?? []).map((page) => page.element),
		...(c.assetTabs ?? []).map((tab) => tab.element),
		...(c.widgets ?? []).map((widget) => widget.element),
		...(c.settingsPanel ? [c.settingsPanel.element] : [])
	];
	for (const tag of elements)
		if (!tag.startsWith(prefix) || tag.length === prefix.length)
			errors.push(`contributes: element "${tag}" must start with "${prefix}"`);

	const functions = new Set(manifest.functions.map((fn) => fn.name));
	if (functions.size !== manifest.functions.length) errors.push('functions: duplicate name');
	for (const page of c.pages ?? [])
		if (page.load && !functions.has(page.load))
			errors.push(`contributes.pages: load "${page.load}" is not a declared function`);
	const pages = new Set((c.pages ?? []).map((page) => page.path));
	for (const entry of c.navigation ?? [])
		if (!pages.has(entry.page))
			errors.push(`contributes.navigation: page "${entry.page}" is not a declared page`);
	for (const widget of c.widgets ?? [])
		if (widget.defaultSize && !widget.sizes.includes(widget.defaultSize))
			errors.push(`contributes.widgets: defaultSize of "${widget.id}" is not in sizes`);
	if (functions.size > 0 && !manifest.image)
		errors.push('image: required when the package declares functions');
	if (manifest.lifecycle.length > 0 && !manifest.image)
		errors.push('image: required when the package declares lifecycle hooks');
	if (manifest.runtime.isolation === 'per-organization' && !manifest.image)
		errors.push('image: required with runtime.isolation per-organization');
	if (new Set(manifest.lifecycle).size !== manifest.lifecycle.length)
		errors.push('lifecycle: duplicate hook');
	const settingNames = manifest.settings.map((s) => s.name);
	if (new Set(settingNames).size !== settingNames.length) errors.push('settings: duplicate name');
	for (const s of manifest.settings)
		if (s.type === 'select' && !s.options?.length)
			errors.push(`settings: "${s.name}" is a select without options`);

	if (options.satisfiesApi && !options.satisfiesApi(manifest.atlasApi))
		errors.push(
			`atlasApi: "${manifest.atlasApi}" does not match this Atlas (${ATLAS_EXTENSION_API})`
		);

	return errors.length ? { ok: false, errors } : { ok: true, manifest };
}

/** Scopes of a manifest that are core API scopes (the rest are `net:host:` and agent grants). */
export const coreScopesOf = (scopes: readonly string[]) =>
	scopes.filter((scope) => !scope.startsWith('net:') && !scope.startsWith('agent:'));
export const netHostsOf = (scopes: readonly string[]) =>
	scopes.filter(isNetHostScope).map((scope) => scope.slice('net:host:'.length));
