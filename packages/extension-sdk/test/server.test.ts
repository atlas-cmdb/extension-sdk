import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createHash, generateKeyPairSync, sign } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import { createServer, type Server } from 'node:http';
import { createExtension, ExtensionError, verifyRequestSignature } from '../src/server.js';

const core = generateKeyPairSync('ed25519');

function signature(path: string, body: string, t = Math.floor(Date.now() / 1000), key = core.privateKey) {
	const digest = createHash('sha256').update(body).digest('hex');
	return `t=${t},sig=${sign(null, Buffer.from(`${t}.POST.${path}.${digest}`), key).toString('base64')}`;
}

let extension: Server;
let api: Server;
let base: string;
const seen: { url?: string; auth?: string } = {};

beforeAll(async () => {
	process.env.ATLAS_CORE_KEY = JSON.stringify(core.publicKey.export({ format: 'jwk' }));
	api = createServer((req, res) => {
		seen.url = req.url;
		seen.auth = req.headers.authorization;
		res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ data: [{ id: 'a1' }] }));
	});
	await new Promise<void>((resolve) => api.listen(0, resolve));
	extension = createServer(
		createExtension({
			functions: {
				async subnets(input: { category: string }, ctx) {
					return ctx.api.get('assets', { category: input.category });
				},
				fail() {
					throw new ExtensionError(422, 'nope');
				}
			}
		}).handler
	);
	await new Promise<void>((resolve) => extension.listen(0, resolve));
	base = `http://127.0.0.1:${(extension.address() as AddressInfo).port}`;
});

afterAll(() => {
	extension.close();
	api.close();
});

const payload = (input: unknown) =>
	JSON.stringify({
		token: 'atlasx_test',
		apiUrl: `http://127.0.0.1:${(api.address() as AddressInfo).port}/api/v1`,
		organization: { id: 'org-a' },
		settings: {},
		input
	});

describe('extension server', () => {
	it('answers health checks', async () => {
		expect((await fetch(`${base}/healthz`)).status).toBe(200);
	});

	it('runs a signed invocation with an API client bound to the token and organisation', async () => {
		const body = payload({ category: 'c1' });
		const response = await fetch(`${base}/invoke/subnets`, {
			method: 'POST',
			headers: { 'x-atlas-signature': signature('/invoke/subnets', body) },
			body
		});
		expect(response.status).toBe(200);
		expect(await response.json()).toEqual({ result: { data: [{ id: 'a1' }] } });
		expect(seen).toEqual({ url: '/api/v1/organizations/org-a/assets?category=c1', auth: 'Bearer atlasx_test' });
	});

	it('rejects unsigned, stale, tampered and foreign-key requests', async () => {
		const body = payload({ category: 'c1' });
		const call = (header?: string, sent = body) =>
			fetch(`${base}/invoke/subnets`, {
				method: 'POST',
				headers: header ? { 'x-atlas-signature': header } : {},
				body: sent
			}).then((r) => r.status);
		expect(await call()).toBe(401);
		expect(await call(signature('/invoke/subnets', body, Math.floor(Date.now() / 1000) - 600))).toBe(401);
		expect(await call(signature('/invoke/subnets', body), payload({ category: 'other' }))).toBe(401);
		expect(await call(signature('/invoke/subnets', body, undefined, generateKeyPairSync('ed25519').privateKey))).toBe(401);
		expect(await call(signature('/invoke/other', body))).toBe(401);
	});

	it('maps ExtensionError and unknown functions', async () => {
		const body = payload(null);
		const fail = await fetch(`${base}/invoke/fail`, {
			method: 'POST',
			headers: { 'x-atlas-signature': signature('/invoke/fail', body) },
			body
		});
		expect(fail.status).toBe(422);
		expect(await fail.json()).toEqual({ error: 'nope' });
		const unknown = await fetch(`${base}/invoke/toString`, {
			method: 'POST',
			headers: { 'x-atlas-signature': signature('/invoke/toString', body) },
			body
		});
		expect(unknown.status).toBe(404);
	});

	it('verifies signatures in isolation', () => {
		expect(verifyRequestSignature(undefined, 'POST', '/x', '', core.publicKey)).toBe(false);
		expect(verifyRequestSignature(signature('/x', 'b'), 'POST', '/x', 'b', core.publicKey)).toBe(true);
	});
});
