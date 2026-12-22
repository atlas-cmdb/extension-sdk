import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createHash, createHmac, generateKeyPairSync, sign } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import { createServer, type IncomingHttpHeaders, type Server } from 'node:http';
import {
	createExtension,
	ExtensionError,
	inboundJson,
	verifyHmacSignature,
	type InboundRequest
} from '../src/server.js';
import { checkManifest } from '../src/manifest.js';

/** 0.5: jobs with a log, file answers, the upstream Authorization header and inbound helpers. */
const core = generateKeyPairSync('ed25519');
const signature = (path: string, body: string) => {
	const t = Math.floor(Date.now() / 1000);
	const digest = createHash('sha256').update(body).digest('hex');
	return `t=${t},sig=${sign(null, Buffer.from(`${t}.POST.${path}.${digest}`), core.privateKey).toString('base64')}`;
};

let extension: Server;
let egress: Server;
let base: string;
const egressSeen: IncomingHttpHeaders[] = [];

beforeAll(async () => {
	process.env.ATLAS_CORE_KEY = JSON.stringify(core.publicKey.export({ format: 'jwk' }));
	egress = createServer((req, res) => {
		egressSeen.push(req.headers);
		res.writeHead(200).end('ok');
	});
	await new Promise<void>((resolve) => egress.listen(0, resolve));
	extension = createServer(
		createExtension({
			functions: {
				report: (_input, ctx) =>
					ctx.file({ contentType: 'text/csv', filename: 'report "1".csv', body: 'a,b\n1,2\n' }),
				async neighbour(input, ctx) {
					return {
						version: ctx.extensions.version('redfish'),
						missing: ctx.extensions.version('zammad'),
						answer: await ctx.extensions.call('redfish', 'system-for-asset', input)
					};
				},
				async upstream(_input, ctx) {
					await ctx.fetch('https://zammad.example/api/v1/tickets', {
						headers: { authorization: 'Token token=secret' }
					});
					return { atlasUrl: ctx.atlasUrl };
				},
				hook: (request: InboundRequest) =>
					verifyHmacSignature(request.body, 'shh', request.headers['x-zammad-signature'], 'sha256=')
						? inboundJson(204, null)
						: inboundJson(401, { error: 'bad signature' })
			},
			jobs: {
				scan(ctx) {
					ctx.log(`scan ${ctx.run.trigger} ${ctx.run.id}`);
					ctx.log(`user: ${'user' in ctx}`);
					return { found: 2 };
				},
				broken(ctx) {
					ctx.log('started');
					throw new ExtensionError(409, 'no agent online');
				}
			}
		}).handler
	);
	await new Promise<void>((resolve) => extension.listen(0, resolve));
	base = `http://127.0.0.1:${(extension.address() as AddressInfo).port}`;
});

afterAll(() => {
	extension.close();
	egress.close();
});

const call = (path: string, input: unknown, extra: Record<string, unknown> = {}) => {
	const body = JSON.stringify({
		token: 'atlasx_test',
		apiUrl: 'http://127.0.0.1:1/api/v1',
		atlasUrl: 'https://atlas.example/',
		organization: { id: 'org-a' },
		settings: {},
		input,
		...extra
	});
	return fetch(`${base}${path}`, {
		method: 'POST',
		headers: { 'x-atlas-signature': signature(path, body) },
		body
	});
};

describe('SDK 0.5', () => {
	it('runs a job without a user and returns its log', async () => {
		const ok = await call('/jobs/scan', { job: 'scan', runId: 'run-1', trigger: 'schedule' });
		expect(ok.status).toBe(200);
		expect(await ok.json()).toEqual({ result: { found: 2 }, log: ['scan schedule run-1', 'user: false'] });
		const failed = await call('/jobs/broken', { job: 'broken', runId: 'run-2', trigger: 'manual' });
		expect(failed.status).toBe(409);
		expect(await failed.json()).toEqual({ error: 'no agent online', log: ['started'] });
		expect((await call('/jobs/nope', {})).status).toBe(404);
	});

	it('answers a file with its type and name', async () => {
		const response = await call('/invoke/report', null);
		expect(response.headers.get('x-atlas-result')).toBe('file');
		expect(response.headers.get('content-type')).toBe('text/csv');
		expect(decodeURIComponent(response.headers.get('x-atlas-filename')!)).toBe('report "1".csv');
		expect(await response.text()).toBe('a,b\n1,2\n');
	});

	it('sends an upstream Authorization through the egress gateway, never the token to the target', async () => {
		const response = await call('/invoke/upstream', null, {
			egressUrl: `http://127.0.0.1:${(egress.address() as AddressInfo).port}/`
		});
		expect(await response.json()).toEqual({ result: { atlasUrl: 'https://atlas.example' } });
		expect(egressSeen.at(-1)).toMatchObject({
			authorization: 'Bearer atlasx_test',
			'x-atlas-upstream-authorization': 'Token token=secret',
			'x-atlas-target': 'https://zammad.example/api/v1/tickets'
		});
	});

	it('calls a function another extension shares, through Atlas', async () => {
		const seen: { url?: string; authorization?: string; body: string }[] = [];
		const atlas = createServer(async (req, res) => {
			let body = '';
			for await (const chunk of req) body += chunk;
			seen.push({ url: req.url, authorization: req.headers.authorization, body });
			res.writeHead(200, { 'content-type': 'application/json' }).end('{"result":{"power":"on"}}');
		});
		await new Promise<void>((resolve) => atlas.listen(0, resolve));
		try {
			const response = await call('/invoke/neighbour', { asset: 'a1' }, {
				apiUrl: `http://127.0.0.1:${(atlas.address() as AddressInfo).port}/api/v1`,
				extensions: { redfish: '1.2.0' }
			});
			expect(await response.json()).toEqual({
				result: { version: '1.2.0', missing: null, answer: { power: 'on' } }
			});
			expect(seen).toEqual([
				{
					url: '/api/v1/organizations/org-a/extension/calls/redfish/system-for-asset',
					authorization: 'Bearer atlasx_test',
					body: '{"input":{"asset":"a1"}}'
				}
			]);
		} finally {
			atlas.close();
		}
	});

	it('checks dependencies in the manifest', () => {
		const manifest = {
			id: 'rack-power',
			name: 'Rack power',
			version: '1.0.0',
			publisher: 'datalab',
			atlasApi: '^1.7',
			scopes: ['extensions:call:redfish'],
			dependencies: { redfish: '^1.1' }
		};
		expect(checkManifest(manifest).ok).toBe(true);
		expect(checkManifest({ ...manifest, dependencies: {} }).ok).toBe(false);
		expect(checkManifest({ ...manifest, dependencies: { redfish: 'latest please' } }).ok).toBe(false);
	});

	it('verifies webhook HMAC signatures in constant time', async () => {
		const body = '{"event":"asset.linked"}';
		const good = `sha256=${createHmac('sha256', 'shh').update(body).digest('hex')}`;
		expect(verifyHmacSignature(body, 'shh', good, 'sha256=')).toBe(true);
		expect(verifyHmacSignature(body, 'other', good, 'sha256=')).toBe(false);
		expect(verifyHmacSignature(body, 'shh', 'sha256=zz', 'sha256=')).toBe(false);
		expect(verifyHmacSignature(body, 'shh', undefined, 'sha256=')).toBe(false);
		const request = (sig: string): InboundRequest => ({
			endpoint: 'webhooks',
			method: 'POST',
			path: 'ticket-links',
			query: {},
			headers: { 'x-zammad-signature': sig },
			body
		});
		expect(await (await call('/invoke/hook', request(good))).json()).toEqual({
			result: { status: 204, body: null }
		});
		expect(await (await call('/invoke/hook', request('sha256=00'))).json()).toEqual({
			result: { status: 401, body: { error: 'bad signature' } }
		});
	});

	it('validates the 1.1 manifest fields like Atlas', () => {
		const base = {
			id: 'zammad',
			name: 'Zammad',
			version: '1.0.0',
			publisher: 'atlas-cmdb',
			atlasApi: '^1.1',
			image: `ghcr.io/atlas-cmdb/zammad@sha256:${'a'.repeat(64)}`,
			functions: [{ name: 'tickets' }, { name: 'api' }],
			settings: [{ name: 'url', label: 'URL', type: 'url' }],
			scopes: ['net:setting:url', 'member:read'],
			jobs: [{ name: 'sync', title: 'Sync', schedule: '@every 1h' }],
			inbound: [{ name: 'ping', function: 'api', methods: ['GET'] }],
			contributes: {
				calendarSources: [{ id: 'tickets', label: 'Tickets', function: 'tickets' }],
				mcpTools: [{ name: 'list_tickets', description: 'List tickets', function: 'tickets' }]
			}
		};
		expect(checkManifest(base).ok).toBe(true);
		const bad = checkManifest({ ...base, scopes: ['net:setting:token'], inbound: [{ name: 'ping', function: 'nope', methods: ['GET'] }] });
		expect(bad.ok).toBe(false);
		expect(bad.ok ? [] : bad.errors.join('\n')).toMatch(/net:setting:token|nope/);
	});
});
