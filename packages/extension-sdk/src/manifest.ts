import semver from 'semver';
import { z } from 'zod';

/** The committed data events and the grant required to receive them. */
export const DATA_EVENT_SCOPES = {
	'asset.created': 'asset:read',
	'asset.updated': 'asset:read',
	'asset.deleted': 'asset:read',
	'asset.state_changed': 'asset:read',
	'relation.created': 'relation:read',
	'relation.updated': 'relation:read',
	'relation.deleted': 'relation:read',
	'calendar.window_changed': 'calendar:read'
} as const;

export type DataEventType = keyof typeof DATA_EVENT_SCOPES;
export const DATA_EVENT_TYPES = Object.keys(DATA_EVENT_SCOPES) as DataEventType[];

export function isDataEventType(value: string): value is DataEventType {
	return Object.hasOwn(DATA_EVENT_SCOPES, value);
}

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
 * Core API scopes an external extension may request in v1. Calendar access is read-only.
 */
export const EXTENSION_CORE_SCOPES = [
	'organization:read',
	'category:read',
	'asset:read',
	'assets:read:all',
	'calendar:read',
	'asset:write',
	'assets:reconcile',
	'relation:read',
	'relation:write',
	'note:read',
	'note:write',
	'history:read',
	'member:read',
	'finding:write',
	'notice:send'
] as const;

/** `net:host:<host>:<port>`: a host the extension's container may reach through the egress proxy. */
export const NET_HOST_SCOPE =
	/^net:host:([a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)*):(\d{1,5})$/;

/**
 * `net:setting:<name>`: the host and port of the organisation's value of url setting `<name>`
 * (a customer's own Zammad, say) may be reached through the egress proxy.
 */
export const NET_SETTING_SCOPE = /^net:setting:([a-z][a-z0-9-]{0,63})$/;

/** The setting name of a `net:setting:` scope, or null. */
export function netSettingOf(value: string): string | null {
	return NET_SETTING_SCOPE.exec(value)?.[1] ?? null;
}

export function isNetHostScope(value: string): boolean {
	const match = NET_HOST_SCOPE.exec(value);
	return !!match && Number(match[5]) > 0 && Number(match[5]) <= 65535;
}

/**
 * `extensions:call:<id>`: the extension may call the shared functions of extension `<id>`,
 * through Atlas and never with more rights than the user it acts for.
 */
const CALL_SCOPE = /^extensions:call:([a-z][a-z0-9]*(?:-[a-z0-9]+)*)$/;
/** Carried by invocation tokens of extensions with any call scope; guards the call route. */
export const EXTENSION_CALLS_SCOPE = 'extension:calls';

/** The extension id of an `extensions:call:` scope, or null. */
export function calledExtensionOf(value: string): string | null {
	return CALL_SCOPE.exec(value)?.[1] ?? null;
}

/**
 * Agent actions an extension may request as `agent:<action>` (the Atlas agent's catalog v1,
 * src/lib/server/agents/catalog.ts; a test keeps both lists equal). `agent:credentials` also
 * lets its jobs use the organisation's agent credentials (SNMP communities, BMC logins).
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
/** Carried by invocation tokens of extensions with any agent scope; guards the job routes. */
export const AGENT_JOBS_SCOPE = 'agent:jobs';

export function isAgentScope(value: string): boolean {
	return (
		value === AGENT_CREDENTIALS_SCOPE ||
		(value.startsWith('agent:') &&
			(AGENT_ACTION_NAMES as readonly string[]).includes(value.slice('agent:'.length)))
	);
}

const AGENT_LABELS: Record<(typeof AGENT_ACTION_NAMES)[number], string> = {
	'net.ping': 'ping addresses',
	'net.tcp_probe': 'test TCP ports',
	'net.arp_table': "read the agent host's ARP table",
	'dns.lookup': 'look up DNS names',
	'snmp.get': 'read SNMP values',
	'snmp.walk': 'walk SNMP tables',
	'http.request': 'make HTTP requests',
	'redfish.get': 'read Redfish (BMC) resources'
};

const SCOPE_LABELS: Record<(typeof EXTENSION_CORE_SCOPES)[number], string> = {
	'organization:read': 'Read the organisation profile',
	'category:read': 'Read categories and their fields',
	'asset:read': 'Read assets',
	'assets:read:all': 'Read assets at every data classification',
	'calendar:read': 'Read organisation calendar events',
	'asset:write': 'Create and change assets',
	'assets:reconcile': 'Match and update assets from discovery',
	'relation:read': 'Read asset relations',
	'relation:write': 'Create and remove asset relations',
	'note:read': 'Read notes',
	'note:write': 'Create and change notes',
	'history:read': 'Read asset history',
	'member:read': 'Read the names and e-mail addresses of organisation members',
	'finding:write': 'Report data quality findings on assets',
	'notice:send': 'Send notifications to organisation members'
};

/** Human-readable description of a scope, for consent screens. */
export function describeScope(scope: string): string {
	if (isNetHostScope(scope)) return `Connect to ${scope.slice('net:host:'.length)}`;
	const setting = netSettingOf(scope);
	if (setting) return `Connect to the address you enter in the "${setting}" setting`;
	if (scope === AGENT_CREDENTIALS_SCOPE)
		return 'Use this organisation’s agent credentials (SNMP, BMC logins) in agent jobs';
	const called = calledExtensionOf(scope);
	if (called) return `Use the functions the "${called}" extension shares`;
	if (isAgentScope(scope))
		return `Let Atlas agents ${AGENT_LABELS[scope.slice('agent:'.length) as keyof typeof AGENT_LABELS]} in your network, within their policy`;
	return SCOPE_LABELS[scope as keyof typeof SCOPE_LABELS] ?? scope;
}

/** Scopes of a manifest that are core API scopes (the rest are `net:host:` and agent grants). */
export const coreScopesOf = (scopes: readonly string[]) =>
	scopes.filter(
		(scope) =>
			!scope.startsWith('net:') &&
			!scope.startsWith('agent:') &&
			calledExtensionOf(scope) === null
	);
export const agentScopesOf = (scopes: readonly string[]) => scopes.filter(isAgentScope);
export const netHostsOf = (scopes: readonly string[]) =>
	scopes.filter(isNetHostScope).map((scope) => scope.slice('net:host:'.length));

/**
 * Manifest of an Atlas extension package (`atlas-extension.json` inside an `.atlasx`).
 * Kept identical to the schema Atlas validates uploads with; Atlas is the authority.
 */

/** Extension API version this Atlas build implements; manifests declare a range (`atlasApi`). */
export const ATLAS_EXTENSION_API = '1.7.0';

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

const fieldName = z.string().regex(/^[a-z][a-z0-9_]{0,47}$/, 'lowercase letters, digits and _');

/** Input types a package field may have, and how its values are stored (see field.repository). */
export const PACKAGE_FIELD_TYPES = [
	'text',
	'textarea',
	'number',
	'checkbox',
	'select',
	'date',
	'datetime',
	'url',
	'email',
	'color',
	/** a list of short texts */
	'tags',
	'json'
] as const;

/**
 * A field the package keeps on assets of the categories it is switched on for (key
 * `<package>.<name>`). Users read it with the asset; only the package writes it.
 */
const packageField = z
	.object({
		name: fieldName,
		label: name,
		type: z.enum(PACKAGE_FIELD_TYPES),
		description: z.string().max(400).optional(),
		options: z
			.array(z.object({ value: z.string().max(100), label: z.string().max(100) }))
			.max(200)
			.optional(),
		/** several options at once; for `select` only, `tags` always holds several */
		multiple: z.boolean().optional(),
		min: z.number().optional(),
		max: z.number().optional(),
		unit: z.string().max(20).optional(),
		/** not listed with the asset's fields (layout data the package shows itself) */
		hidden: z.boolean().optional(),
		/** found by the organisation search */
		searchable: z.boolean().optional()
	})
	.strict();

/**
 * A column the package reads in the spreadsheet import (`contributes.import`). The sheet header
 * is the name, an alias, or `<package>.<name>`; a name core already knows (e.g. `part_number`)
 * reads that core column instead of adding one.
 */
const importColumn = z
	.object({
		name: fieldName,
		label: name.optional(),
		description: z.string().min(1).max(400),
		aliases: z.array(z.string().min(1).max(48)).max(10).optional(),
		/** kept as text in the template, so Excel leaves serials and part numbers alone */
		text: z.boolean().optional(),
		/** a dropdown in the template */
		options: z.array(z.string().min(1).max(100)).max(200).optional()
	})
	.strict();

const ASSET_STATES = ['ACTIVE', 'DEGRADED', 'MAINTENANCE', 'INACTIVE', 'DEPRECATED'] as const;
const effects = z.partialRecord(z.enum(ASSET_STATES), z.enum(ASSET_STATES));

/** A relation type the package owns (key `<package>.<name>`); only the package writes them. */
const relationKind = z
	.object({
		name: fieldName,
		label: name,
		reverseLabel: name,
		description: z.string().max(400).optional(),
		icon,
		/** how a state of the target (forward) or source (reverse) affects the other side */
		effects: z.object({ forward: effects.optional(), reverse: effects.optional() }).optional(),
		maxTargetsPerSource: z.number().int().min(1).max(1000).optional(),
		acyclic: z.boolean().optional(),
		properties: z
			.record(
				fieldName,
				z
					.object({
						type: z.enum(['string', 'number', 'boolean']),
						label: z.string().max(80).optional(),
						required: z.boolean().optional(),
						options: z.array(z.string().max(100)).max(100).optional()
					})
					.strict()
			)
			.optional()
	})
	.strict();

const scope = z
	.string()
	.refine(
		(value) =>
			(EXTENSION_CORE_SCOPES as readonly string[]).includes(value) ||
			isNetHostScope(value) ||
			netSettingOf(value) !== null ||
			isAgentScope(value) ||
			calledExtensionOf(value) !== null,
		{ message: 'unknown or not allowed scope' }
	);

/** Extension id → semver range. */
const extensionRanges = z
	.record(
		id,
		z
			.string()
			.max(100)
			.refine((range) => range.trim() !== '' && semver.validRange(range) !== null, {
				message: 'a version range, e.g. ^1.2'
			})
	)
	.refine((ranges) => Object.keys(ranges).length <= 20, { message: 'at most 20 extensions' })
	.default({});

const setting = z.object({
	name: z.string().regex(/^[a-z][a-z0-9-]{0,63}$/),
	label: name,
	/**
	 * `list`: several values (delivered as `string[]`); `url`: an http(s) address (with
	 * `net:setting:<name>` the container may connect to it); `credential`: the name of one of the
	 * organisation's agent credentials (only the name is delivered).
	 */
	type: z.enum([
		'text',
		'secret',
		'number',
		'boolean',
		'select',
		'category',
		'list',
		'url',
		'credential'
	]),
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
					/** under the title in the page header; the page can change it (`atlas.page`) */
					description: z.string().min(1).max(200).optional(),
					element,
					load: fnName.optional(),
					/** `fullscreen`: the page fills the window next to the sidebar (no page padding) */
					layout: z.enum(['default', 'fullscreen']).optional(),
					permission
				})
			)
			.max(20)
			.optional(),
		assetTabs: z
			.array(
				z.object({
					id,
					label: name,
					icon,
					element,
					/** `category`: only on assets of categories the package is switched on for */
					when: z.enum(['always', 'category']).optional(),
					permission
				})
			)
			.max(10)
			.optional(),
		/** a switch in category settings that attaches the package's `fields` to the category */
		categoryToggle: z
			.object({ label: name, description: z.string().max(400).optional() })
			.optional(),
		/** shown on the asset page in place of the package's fields (categories it is on for) */
		assetSection: z.object({ title: name.optional(), element }).optional(),
		/** shown in Add asset for categories the package is on for; reports values to create with */
		addAssetSection: z.object({ element }).optional(),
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
		settingsPanel: z.object({ element }).optional(),
		/**
		 * Columns of the spreadsheet import and the element that plans them: the import page runs
		 * the element's `planImport` in the browser and commits what it returns with the import
		 * (docs/extension-framework.md, "Import contribution").
		 */
		import: z
			.object({ element, columns: z.array(importColumn).min(1).max(40) })
			.strict()
			.optional(),
		/** live readings for an asset (asset page, DCIM); called by core without a user */
		metrics: z.object({ function: fnName }).optional(),
		/** events for the organisation calendar; called by core without a user */
		calendarSources: z
			.array(z.object({ id, label: name, function: fnName }))
			.max(5)
			.optional(),
		/** tools offered to MCP clients, called on behalf of the MCP user */
		mcpTools: z
			.array(
				z.object({
					name: z.string().regex(/^[a-z][a-z0-9_]{0,47}$/),
					description: z.string().min(1).max(500),
					function: fnName,
					/** JSON Schema of the tool input (object), at most 8 KB */
					input: z
						.record(z.string(), z.unknown())
						.refine((schema) => JSON.stringify(schema).length <= 8192, 'input schema over 8 KB')
						.optional()
				})
			)
			.max(20)
			.optional()
	})
	.strict();

const jobName = z.string().regex(/^[a-z][a-z0-9-]{0,47}$/);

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
			.array(
				z.object({
					name: fnName,
					permission,
					/** other extensions may call it (`extensions.call`); everything else stays private */
					shared: z.boolean().optional()
				})
			)
			.max(50)
			.default([]),
		/** lifecycle hooks the server part handles: install, upgrade, uninstall */
		lifecycle: z
			.array(z.enum(['install', 'upgrade', 'uninstall']))
			.max(3)
			.default([]),
		hooks: z.array(z.enum(DATA_EVENT_TYPES)).max(DATA_EVENT_TYPES.length).default([]),
		/**
		 * `per-organization`: one container per organisation instead of one shared by all, for
		 * server parts that keep tenant data in memory (docs/extension-framework.md, "Containers").
		 */
		runtime: z
			.object({ isolation: z.enum(['shared', 'per-organization']).default('shared') })
			.default({ isolation: 'shared' }),
		/**
		 * Background jobs run by core on a schedule (or "Run now"), without a user. `schedule` is
		 * the default (cron, `@hourly`/`@daily`/…, `@every 15m`); organisations may change it.
		 */
		jobs: z
			.array(
				z.object({
					name: jobName,
					title: name,
					schedule: z.string().max(100).optional(),
					timeoutSeconds: z.number().int().min(10).max(3600).default(600)
				})
			)
			.max(10)
			.default([]),
		/**
		 * Endpoints external systems call through Atlas, at
		 * `/api/v1/organizations/<organization>/extensions/<id>/inbound/<name>/…`, with an inbound token of that organisation.
		 * The function runs without a user and answers `{ status, headers, body }`.
		 */
		inbound: z
			.array(
				z.object({
					name: jobName,
					function: fnName,
					methods: z
						.array(z.enum(['GET', 'POST', 'PUT', 'PATCH', 'DELETE']))
						.min(1)
						.max(5)
				})
			)
			.max(10)
			.default([]),
		/**
		 * Extensions this one needs, id → version range: an organisation can only use it while they
		 * are enabled there. To call their shared functions, ask for `extensions:call:<id>` as well.
		 */
		dependencies: extensionRanges,
		/** Extensions this one uses when they are there; `extensions.version(id)` tells. */
		optionalDependencies: extensionRanges,
		/** fields the package keeps on assets, see `categoryToggle` */
		fields: z.array(packageField).max(200).default([]),
		/** relation types the package owns */
		relationKinds: z.array(relationKind).max(20).default([]),
		contributes: contributes.default({})
	})
	.strict();

/** How the import compares sheet headers: lowercase, runs of other characters as `_`. */
export const headerKey = (header: string) =>
	header
		.trim()
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, '_')
		.replace(/^_|_$/g, '');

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
		...(c.settingsPanel ? [c.settingsPanel.element] : []),
		...(c.assetSection ? [c.assetSection.element] : []),
		...(c.addAssetSection ? [c.addAssetSection.element] : []),
		...(c.import ? [c.import.element] : [])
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
	if ((manifest.lifecycle.length > 0 || manifest.hooks.length > 0) && !manifest.image)
		errors.push('image: required when the package declares hooks');
	if (new Set(manifest.hooks).size !== manifest.hooks.length) errors.push('hooks: duplicate hook');
	for (const hook of manifest.hooks) {
		const required = DATA_EVENT_SCOPES[hook];
		if (!manifest.scopes.includes(required)) errors.push(`hooks: ${hook} requires ${required}`);
	}
	if (manifest.runtime.isolation === 'per-organization' && !manifest.image)
		errors.push('image: required with runtime.isolation per-organization');
	if (new Set(manifest.lifecycle).size !== manifest.lifecycle.length)
		errors.push('lifecycle: duplicate hook');
	const settingNames = manifest.settings.map((s) => s.name);
	if (new Set(settingNames).size !== settingNames.length) errors.push('settings: duplicate name');
	for (const s of manifest.settings)
		if (s.type === 'select' && !s.options?.length)
			errors.push(`settings: "${s.name}" is a select without options`);

	const declared = (fn: string, where: string) => {
		if (!functions.has(fn)) errors.push(`${where}: "${fn}" is not a declared function`);
	};
	if (c.metrics) declared(c.metrics.function, 'contributes.metrics');
	for (const source of c.calendarSources ?? [])
		declared(source.function, 'contributes.calendarSources');
	for (const tool of c.mcpTools ?? []) declared(tool.function, 'contributes.mcpTools');
	for (const endpoint of manifest.inbound) declared(endpoint.function, 'inbound');
	const unique = (values: string[], where: string) => {
		if (new Set(values).size !== values.length) errors.push(`${where}: duplicate name`);
	};
	unique(
		manifest.jobs.map((job) => job.name),
		'jobs'
	);
	unique(
		manifest.inbound.map((endpoint) => endpoint.name),
		'inbound'
	);
	unique(
		(c.mcpTools ?? []).map((tool) => tool.name),
		'contributes.mcpTools'
	);
	unique(
		(c.calendarSources ?? []).map((source) => source.id),
		'contributes.calendarSources'
	);
	unique(
		manifest.fields.map((field) => field.name),
		'fields'
	);
	unique(
		manifest.relationKinds.map((kind) => kind.name),
		'relationKinds'
	);
	for (const field of manifest.fields)
		if (field.type === 'select' && !field.options?.length)
			errors.push(`fields: "${field.name}" is a select without options`);
	if ((c.categoryToggle || c.assetSection || c.addAssetSection) && !manifest.fields.length)
		errors.push('fields: categoryToggle, assetSection and addAssetSection need fields');
	if (c.import) {
		unique(
			c.import.columns.map((column) => column.name),
			'contributes.import.columns'
		);
		const normalized = c.import.columns.flatMap((column) =>
			[column.name, ...(column.aliases ?? [])].map(headerKey)
		);
		if (new Set(normalized).size !== normalized.length)
			errors.push('contributes.import.columns: a name or alias is used twice');
	}
	if (manifest.jobs.length > 0 && !manifest.image)
		errors.push('image: required when the package declares jobs');
	const required = Object.keys(manifest.dependencies);
	const optional = Object.keys(manifest.optionalDependencies);
	for (const dependency of [...required, ...optional])
		if (dependency === manifest.id) errors.push('dependencies: an extension cannot need itself');
	for (const dependency of optional)
		if (required.includes(dependency))
			errors.push(`optionalDependencies: "${dependency}" is also in dependencies`);
	for (const scope of manifest.scopes) {
		const called = calledExtensionOf(scope);
		if (called !== null && !required.includes(called) && !optional.includes(called))
			errors.push(`scopes: "${scope}" needs "${called}" in dependencies or optionalDependencies`);
	}
	for (const scope of manifest.scopes) {
		const setting = netSettingOf(scope);
		if (setting === null) continue;
		if (manifest.settings.find((s) => s.name === setting)?.type !== 'url')
			errors.push(`scopes: "${scope}" must name a url setting`);
	}

	if (options.satisfiesApi && !options.satisfiesApi(manifest.atlasApi))
		errors.push(
			`atlasApi: "${manifest.atlasApi}" does not match this Atlas (${ATLAS_EXTENSION_API})`
		);

	return errors.length ? { ok: false, errors } : { ok: true, manifest };
}
