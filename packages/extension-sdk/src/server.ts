import { createHash, createPublicKey, verify, type JsonWebKey, type KeyObject } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { AtlasClient } from './client.js';

export {
	AtlasApiError,
	AtlasClient,
	type AgentJob,
	type AgentJobInput,
	type AgentJobStatus,
	type ExtensionRecord
} from './client.js';

/**
 * Server part of an Atlas extension: the HTTP contract Atlas calls inside the container.
 *
 *   GET  /healthz          liveness
 *   GET  /manifest         the packaged atlas-extension.json
 *   POST /invoke/:fn       run a declared function (UI calls, page `load`)
 *   POST /hooks/:event     lifecycle: install, upgrade, uninstall (per organisation)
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

export type FunctionContext = {
	organization: { id: string };
	/** the user the call is on behalf of (absent for instance admins who are not members) */
	user?: { id: string; permissions: string[] };
	/** the organisation's settings for this extension (`manifest.settings`), secrets included */
	settings: Record<string, string | number | boolean | null>;
	/** Atlas API, authenticated with this invocation's token */
	api: AtlasClient;
	/** HTTP(S) to hosts granted with `net:host:` scopes (through Atlas' egress gateway) */
	fetch: (url: string, init?: RequestInit) => Promise<Response>;
	/** aborted when Atlas stops waiting */
	signal: AbortSignal;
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

export type ExtensionDefinition = {
	functions: Record<string, ExtensionFunction>;
	lifecycle?: LifecycleHooks;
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
const LIFECYCLE_EVENTS = ['install', 'upgrade', 'uninstall'] as const;

type Payload = {
	token: string;
	apiUrl: string;
	egressUrl?: string;
	organization: { id: string };
	user?: { id: string; permissions: string[] };
	settings: Record<string, string | number | boolean | null>;
	input: unknown;
};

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
		if (request.method !== 'POST' || (!invoke && !hook)) return send(response, 404, { error: 'not found' });

		const body = await readBody(request);
		const signature = request.headers[SIGNATURE_HEADER];
		const key = await loadCoreKey();
		if (!verifyRequestSignature(Array.isArray(signature) ? signature[0] : signature, 'POST', url.pathname, body, key))
			return send(response, 401, { error: 'invalid signature' });

		const payload = JSON.parse(body) as Payload;
		const controller = new AbortController();
		const timer = setTimeout(() => controller.abort(), hook ? HOOK_TIMEOUT_MS : FUNCTION_TIMEOUT_MS);
		request.on('close', () => controller.abort());
		const ctx: FunctionContext = {
			organization: payload.organization,
			user: payload.user,
			settings: payload.settings ?? {},
			api: new AtlasClient({
				apiUrl: payload.apiUrl,
				token: payload.token,
				organizationId: payload.organization.id,
				signal: controller.signal
			}),
			fetch: egressFetch(payload, controller.signal),
			signal: controller.signal
		};
		try {
			if (hook) {
				const event = decodeURIComponent(hook[1]!) as (typeof LIFECYCLE_EVENTS)[number];
				if (!LIFECYCLE_EVENTS.includes(event)) return send(response, 404, { error: `unknown hook ${event}` });
				const { user: _user, ...hookCtx } = ctx;
				const input = (payload.input ?? {}) as { from?: string | null; to?: string };
				const hooks = definition.lifecycle ?? {};
				if (event === 'upgrade')
					await hooks.upgrade?.(hookCtx, { from: input.from ?? '0.0.0', to: input.to ?? '' });
				else await hooks[event]?.(hookCtx);
				return send(response, 200, { result: null });
			}
			const name = decodeURIComponent(invoke![1]!);
			const fn = Object.hasOwn(definition.functions, name) ? definition.functions[name] : undefined;
			if (!fn) return send(response, 404, { error: `unknown function ${name}` });
			const result = await fn(payload.input, ctx);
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
