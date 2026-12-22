import {
	createHash,
	createHmac,
	createPublicKey,
	timingSafeEqual,
	verify,
	type JsonWebKey,
	type KeyObject
} from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { AtlasClient } from './client.js';
import { isDataEventType, type DataEventType } from './manifest.js';

export {
	AtlasApiError,
	AtlasClient,
	type AgentJob,
	type AgentJobInput,
	type AgentJobStatus,
	type ChangeOp,
	type ExtensionRecord,
	type Finding,
	type Member,
	type Notice,
	type PackageAsset,
	type PackageData,
	type ReconcileItem,
	type ReconcileResult
} from './client.js';

/**
 * Server part of an Atlas extension: the HTTP contract Atlas calls inside the container.
 *
 *   GET  /healthz          liveness
 *   GET  /manifest         the packaged atlas-extension.json
 *   POST /invoke/:fn       run a declared function (UI calls, page `load`)
 *   POST /hooks/:event     lifecycle or committed data event (per organisation)
 *   POST /jobs/:name       a background job (manifest `jobs`), on its schedule or "Run now"
 *
 * Every request from Atlas is signed with Atlas' extension key; unsigned, stale or tampered
 * requests are rejected. Each invocation brings a short-lived token for the Atlas API, scoped
 * to the calling organisation, the approved scopes and the user's role.
 *
 * ```ts
 * import { createExtension } from '@atlas-cmdb/extension-sdk/server';
 *
 * createExtension({
 *   functions: {
 *     async subnets(_input, ctx) {
 *       return ctx.api.get('assets', { category: String(ctx.settings['subnet-category']) });
 *     }
 *   }
 * }).listen();
 * ```
 */

export type SettingValue = string | number | boolean | string[] | null;

/** What a function returns to answer with a file instead of JSON (see `ctx.file`). */
export type FileAnswer = {
	readonly [FILE]: true;
	contentType: string;
	filename: string;
	body: Uint8Array | string;
};
const FILE = Symbol('atlas-file');

export type Extensions = {
	/** installed version when the extension works in this organisation, else null */
	version: (extension: string) => string | null;
	/**
	 * Call a function the other extension marked `shared` (scope `extensions:call:<id>`), for the
	 * same user as this call. Without a user (jobs, hooks) only functions every member may use.
	 * Throws `AtlasApiError` with the other extension's status and message.
	 */
	call: <T = unknown>(extension: string, fn: string, input?: unknown) => Promise<T>;
};

export type FunctionContext = {
	organization: { id: string };
	/**
	 * the user the call is on behalf of; absent for instance admins who are not members and for
	 * calls without a user (providers, inbound endpoints, jobs, lifecycle hooks)
	 */
	user?: { id: string; permissions: string[] };
	/** the organisation's settings for this extension (`manifest.settings`), secrets included */
	settings: Record<string, SettingValue>;
	/** other extensions this one declares (`dependencies`, `optionalDependencies`) */
	extensions: Extensions;
	/** Atlas API, authenticated with this invocation's token */
	api: AtlasClient;
	/**
	 * HTTP(S) to hosts granted with `net:host:` or `net:setting:` scopes (through Atlas' egress
	 * gateway). An `authorization` header is passed to the target; nothing else of Atlas is.
	 */
	fetch: (url: string, init?: RequestInit) => Promise<Response>;
	/** public URL of this Atlas, for links into its UI (e.g. `${atlasUrl}/dashboard/<org>/…`) */
	atlasUrl: string;
	/** answer with a file (served by Atlas as a download, or inline for images and PDFs) */
	file: (file: { contentType: string; filename: string; body: Uint8Array | string }) => FileAnswer;
	/** aborted when Atlas stops waiting */
	signal: AbortSignal;
};

/** Context of a background job: no user, and `log` lines kept with the run in Atlas. */
export type JobContext = Omit<FunctionContext, 'user' | 'file'> & {
	/** add a line to the run's log (shown on the extension's Configure page) */
	log: (message: string) => void;
	run: { id: string; trigger: 'manual' | 'schedule' };
};

export type ExtensionJob = (ctx: JobContext) => unknown | Promise<unknown>;

/** What an inbound endpoint function receives (manifest `inbound`). */
export type InboundRequest = {
	endpoint: string;
	method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
	/** the path after `/api/v1/organizations/<organization>/extensions/<id>/inbound/<endpoint>/` (may be empty) */
	path: string;
	query: Record<string, string | string[]>;
	/** allow-listed request headers, lower case (never Authorization or cookies) */
	headers: Record<string, string>;
	/** the raw body (verify webhook signatures over this), or null */
	body: string | null;
};

/** What an inbound endpoint function answers; a body that is not a string is sent as JSON. */
export type InboundResponse = {
	status?: number;
	headers?: Record<string, string>;
	body?: unknown;
};

export type ExtensionFunction = (input: any, ctx: FunctionContext) => unknown | Promise<unknown>;

/** Context of a lifecycle hook: like a function call, but for the organisation, without a user. */
export type LifecycleContext = Omit<FunctionContext, 'user'>;

/**
 * Lifecycle hooks, declared in the manifest's `lifecycle`. Atlas calls them per organisation:
 * `install` when it first enables the extension, `upgrade` when its data is behind the
 * installed version, `uninstall` before its data is removed. They may be retried, so keep them
 * idempotent; throwing fails the step (a failed install leaves the extension disabled).
 */
export type LifecycleHooks = {
	install?: (ctx: LifecycleContext) => unknown | Promise<unknown>;
	upgrade?: (ctx: LifecycleContext, versions: { from: string; to: string }) => unknown | Promise<unknown>;
	uninstall?: (ctx: LifecycleContext) => unknown | Promise<unknown>;
};

export type DataHookEvent = {
	id: string;
	event: DataEventType;
	entity_id: string;
	change_id: string;
	source: string;
	field_changes: string[];
	created_at: string;
};

export type DataHooks = Partial<
	Record<DataEventType, (event: DataHookEvent, ctx: LifecycleContext) => unknown | Promise<unknown>>
>;

export type ExtensionDefinition = {
	functions?: Record<string, ExtensionFunction>;
	lifecycle?: LifecycleHooks;
	/** Committed data hooks declared in the manifest, with at-least-once delivery. */
	hooks?: DataHooks;
	/** background jobs, by the names in the manifest's `jobs` */
	jobs?: Record<string, ExtensionJob>;
	/** path of the manifest served at /manifest (default: ./atlas-extension.json) */
	manifestPath?: string;
};

/** Throw to answer with a status and message the user may see. */
export class ExtensionError extends Error {
	constructor(
		readonly status: number,
		message: string
	) {
		super(message);
	}
}

export const SIGNATURE_HEADER = 'x-atlas-signature';
const MAX_SKEW_SECONDS = 60;
const MAX_BODY_BYTES = 2 * 1024 * 1024;
const FUNCTION_TIMEOUT_MS = 14_000;
const HOOK_TIMEOUT_MS = 58_000;
// Atlas stops a job at its manifest timeout (≤ 1 h) and closes the request, which aborts it
const JOB_TIMEOUT_MS = 61 * 60_000;
const MAX_LOG_LINES = 500;
const LIFECYCLE_EVENTS = ['install', 'upgrade', 'uninstall'] as const;

type Payload = {
	token: string;
	apiUrl: string;
	egressUrl?: string;
	atlasUrl?: string;
	organization: { id: string };
	user?: { id: string; permissions: string[] };
	settings: Record<string, SettingValue>;
	/** declared extensions that work in the organisation: id → version (Atlas 1.7+) */
	extensions?: Record<string, string>;
	input: unknown;
};

/** Header the egress gateway turns back into `Authorization` towards the target. */
export const UPSTREAM_AUTHORIZATION_HEADER = 'x-atlas-upstream-authorization';
export const RESULT_HEADER = 'x-atlas-result';
export const FILENAME_HEADER = 'x-atlas-filename';

/**
 * Check a webhook's HMAC-SHA256 signature over the raw body, e.g.
 * `verifyHmacSignature(request.body, secret, request.headers['x-zammad-signature'], 'sha256=')`.
 * Compares in constant time; false for a missing or malformed signature.
 */
export function verifyHmacSignature(
	body: string | null,
	secret: string,
	signature: string | undefined,
	prefix = ''
): boolean {
	if (!secret || !signature || !signature.startsWith(prefix)) return false;
	const given = signature.slice(prefix.length).trim().toLowerCase();
	if (!/^[0-9a-f]{64}$/.test(given)) return false;
	const expected = createHmac('sha256', secret)
		.update(body ?? '')
		.digest();
	return timingSafeEqual(expected, Buffer.from(given, 'hex'));
}

/** An inbound answer: `inboundJson(200, { ok: true })`. */
export function inboundJson(status: number, body: unknown, headers?: Record<string, string>): InboundResponse {
	return { status, body, ...(headers ? { headers } : {}) };
}

/** Verify `t=<unix>,sig=<base64>` over `<t>.<METHOD>.<path>.<sha256(body)>`. */
export function verifyRequestSignature(
	header: string | undefined,
	method: string,
	path: string,
	body: string,
	key: KeyObject,
	now = Date.now()
): boolean {
	const match = /^t=(\d+),sig=([A-Za-z0-9+/=]+)$/.exec(header ?? '');
	if (!match) return false;
	const t = Number(match[1]);
	if (!Number.isFinite(t) || Math.abs(now / 1000 - t) > MAX_SKEW_SECONDS) return false;
	const digest = createHash('sha256').update(body).digest('hex');
	try {
		return verify(
			null,
			Buffer.from(`${t}.${method.toUpperCase()}.${path}.${digest}`),
			key,
			Buffer.from(match[2]!, 'base64')
		);
	} catch {
		return false;
	}
}

let coreKey: Promise<KeyObject> | null = null;

/**
 * Atlas' public key: `ATLAS_CORE_KEY` (JWK, set by the runner) or fetched once from
 * `ATLAS_CORE_KEYS_URL` (JWKS, e.g. `https://atlas.example/api/v1/extensions/keys` in dev).
 */
export function loadCoreKey(environment = process.env): Promise<KeyObject> {
	coreKey ??= (async () => {
		let jwk: JsonWebKey | undefined;
		if (environment.ATLAS_CORE_KEY) jwk = JSON.parse(environment.ATLAS_CORE_KEY) as JsonWebKey;
		else if (environment.ATLAS_CORE_KEYS_URL) {
			const response = await fetch(environment.ATLAS_CORE_KEYS_URL);
			if (!response.ok) throw new Error(`Could not fetch ${environment.ATLAS_CORE_KEYS_URL}`);
			jwk = ((await response.json()) as { keys: JsonWebKey[] }).keys[0];
		}
		if (!jwk) throw new Error('Set ATLAS_CORE_KEY or ATLAS_CORE_KEYS_URL');
		return createPublicKey({ key: jwk, format: 'jwk' });
	})().catch((error) => {
		coreKey = null;
		throw error;
	});
	return coreKey;
}

function egressFetch(payload: Payload, signal: AbortSignal) {
	return async (url: string, init: RequestInit = {}) => {
		if (!payload.egressUrl) return fetch(url, { ...init, signal }); // dev runtime: direct
		const headers = new Headers(init.headers);
		const upstream = headers.get('authorization');
		headers.delete(UPSTREAM_AUTHORIZATION_HEADER);
		if (upstream) headers.set(UPSTREAM_AUTHORIZATION_HEADER, upstream);
		headers.set('authorization', `Bearer ${payload.token}`);
		headers.set('x-atlas-target', url);
		headers.set('x-atlas-method', (init.method ?? 'GET').toUpperCase());
		return fetch(payload.egressUrl, { method: 'POST', headers, body: init.body, signal });
	};
}

async function readBody(request: IncomingMessage): Promise<string> {
	const chunks: Buffer[] = [];
	let size = 0;
	for await (const chunk of request) {
		size += (chunk as Buffer).length;
		if (size > MAX_BODY_BYTES) throw new ExtensionError(413, 'Request too large');
		chunks.push(chunk as Buffer);
	}
	return Buffer.concat(chunks).toString('utf8');
}

const isFile = (value: unknown): value is FileAnswer =>
	!!value && typeof value === 'object' && (value as FileAnswer)[FILE] === true;

function sendFile(response: ServerResponse, file: FileAnswer) {
	const bytes = typeof file.body === 'string' ? Buffer.from(file.body) : Buffer.from(file.body);
	response.writeHead(200, {
		'content-type': file.contentType || 'application/octet-stream',
		'content-length': bytes.length,
		[RESULT_HEADER]: 'file',
		[FILENAME_HEADER]: encodeURIComponent(file.filename || 'download')
	});
	response.end(bytes);
}

function send(response: ServerResponse, status: number, body: unknown) {
	const text = JSON.stringify(body);
	response.writeHead(status, { 'content-type': 'application/json', 'content-length': Buffer.byteLength(text) });
	response.end(text);
}

export function createExtension(definition: ExtensionDefinition) {
	const manifestPath = definition.manifestPath ?? 'atlas-extension.json';

	async function handle(request: IncomingMessage, response: ServerResponse) {
		const url = new URL(request.url ?? '/', 'http://extension');
		if (request.method === 'GET' && url.pathname === '/healthz') return send(response, 200, { ok: true });
		if (request.method === 'GET' && url.pathname === '/manifest') {
			try {
				return send(response, 200, JSON.parse(readFileSync(manifestPath, 'utf8')));
			} catch {
				return send(response, 404, { error: 'no manifest' });
			}
		}
		const invoke = /^\/invoke\/([^/]+)$/.exec(url.pathname);
		const hook = /^\/hooks\/([^/]+)$/.exec(url.pathname);
		const job = /^\/jobs\/([^/]+)$/.exec(url.pathname);
		if (request.method !== 'POST' || (!invoke && !hook && !job))
			return send(response, 404, { error: 'not found' });

		const body = await readBody(request);
		const signature = request.headers[SIGNATURE_HEADER];
		const key = await loadCoreKey();
		if (!verifyRequestSignature(Array.isArray(signature) ? signature[0] : signature, 'POST', url.pathname, body, key))
			return send(response, 401, { error: 'invalid signature' });

		const payload = JSON.parse(body) as Payload;
		const controller = new AbortController();
		const timer = setTimeout(
			() => controller.abort(),
			job ? JOB_TIMEOUT_MS : hook ? HOOK_TIMEOUT_MS : FUNCTION_TIMEOUT_MS
		);
		// the request is done once its body is read; a closed response means Atlas gave up
		response.on('close', () => {
			if (!response.writableFinished) controller.abort();
		});
		const api = new AtlasClient({
			apiUrl: payload.apiUrl,
			token: payload.token,
			organizationId: payload.organization.id,
			signal: controller.signal,
			patient: !!job
		});
		const versions = new Map(Object.entries(payload.extensions ?? {}));
		const ctx: FunctionContext = {
			organization: payload.organization,
			user: payload.user,
			settings: payload.settings ?? {},
			extensions: {
				version: (extension) => versions.get(extension) ?? null,
				call: (extension, fn, input) => api.callExtension(extension, fn, input)
			},
			api,
			fetch: egressFetch(payload, controller.signal),
			atlasUrl: (payload.atlasUrl ?? '').replace(/\/$/, ''),
			file: (file) => ({ [FILE]: true, ...file }),
			signal: controller.signal
		};
		try {
			if (job) {
				const name = decodeURIComponent(job[1]!);
				const run = Object.hasOwn(definition.jobs ?? {}, name) ? definition.jobs![name] : undefined;
				if (!run) return send(response, 404, { error: `unknown job ${name}` });
				const log: string[] = [];
				const input = (payload.input ?? {}) as { runId?: string; trigger?: 'manual' | 'schedule' };
				const { user: _user, file: _file, ...base } = ctx;
				const jobCtx: JobContext = {
					...base,
					run: { id: input.runId ?? '', trigger: input.trigger ?? 'manual' },
					log: (message) => {
						if (log.length < MAX_LOG_LINES) log.push(String(message).slice(0, 1000));
					}
				};
				try {
					const result = await run(jobCtx);
					return send(response, 200, { result: result ?? null, log });
				} catch (error) {
					if (!(error instanceof ExtensionError)) console.error(error);
					const message = error instanceof Error ? error.message : String(error);
					return send(response, error instanceof ExtensionError ? error.status : 500, { error: message, log });
				}
			}
			if (hook) {
				const event = decodeURIComponent(hook[1]!);
				const { user: _user, ...hookCtx } = ctx;
				if (isDataEventType(event)) {
					const run = definition.hooks?.[event];
					if (!run) return send(response, 404, { error: `unknown hook ${event}` });
					const input = payload.input as DataHookEvent | undefined;
					if (!input || input.event !== event || typeof input.id !== 'string')
						return send(response, 400, { error: 'invalid data hook input' });
					await run(input, hookCtx);
					return send(response, 200, { result: null });
				}
				const lifecycle = event as (typeof LIFECYCLE_EVENTS)[number];
				if (!LIFECYCLE_EVENTS.includes(lifecycle)) return send(response, 404, { error: `unknown hook ${event}` });
				const input = (payload.input ?? {}) as { from?: string | null; to?: string };
				const hooks = definition.lifecycle ?? {};
				if (lifecycle === 'upgrade')
					await hooks.upgrade?.(hookCtx, { from: input.from ?? '0.0.0', to: input.to ?? '' });
				else await hooks[lifecycle]?.(hookCtx);
				return send(response, 200, { result: null });
			}
			const name = decodeURIComponent(invoke![1]!);
			const functions = definition.functions ?? {};
			const fn = Object.hasOwn(functions, name) ? functions[name] : undefined;
			if (!fn) return send(response, 404, { error: `unknown function ${name}` });
			const result = await fn(payload.input, ctx);
			if (isFile(result)) return sendFile(response, result);
			return send(response, 200, { result: result ?? null });
		} finally {
			clearTimeout(timer);
		}
	}

	const handler = (request: IncomingMessage, response: ServerResponse) => {
		handle(request, response).catch((error: unknown) => {
			if (error instanceof ExtensionError) return send(response, error.status, { error: error.message });
			console.error(error);
			if (!response.headersSent) send(response, 500, { error: 'internal error' });
		});
	};

	return {
		handler,
		listen(port = Number(process.env.PORT ?? 8080)) {
			const server = createServer(handler);
			server.listen(port, () => console.log(`extension listening on :${port}`));
			const stop = () => server.close(() => process.exit(0));
			process.once('SIGTERM', stop);
			process.once('SIGINT', stop);
			return server;
		}
	};
}
