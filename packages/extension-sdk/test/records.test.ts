import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { AddressInfo } from 'node:net';
import { createServer, type Server } from 'node:http';
import { AtlasClient } from '../src/server.js';

/** A fake Atlas that answers bulk record writes: keys starting with "old" already exist. */
let api: Server;
let client: AtlasClient;
const batches: { method: string; url: string; size: number }[] = [];

beforeAll(async () => {
	api = createServer(async (req, res) => {
		let raw = '';
		for await (const chunk of req) raw += chunk;
		const records: { key: string }[] = JSON.parse(raw).records;
		batches.push({ method: req.method!, url: req.url!, size: records.length });
		const updated = records.filter((record) => record.key.startsWith('old')).length;
		res
			.writeHead(200, { 'content-type': 'application/json' })
			.end(JSON.stringify({ created: records.length - updated, updated }));
	});
	await new Promise<void>((resolve) => api.listen(0, resolve));
	client = new AtlasClient({
		apiUrl: `http://127.0.0.1:${(api.address() as AddressInfo).port}/api/v1`,
		token: 'atlasx_test',
		organizationId: 'org-a'
	});
});

afterAll(() => api.close());

describe('ctx.api.records(...).putMany', () => {
	it('writes in batches of 500 and adds up what was created and updated', async () => {
		const records = Array.from({ length: 1022 }, (_, i) => ({
			key: `${i < 10 ? 'old' : 'new'}-${i}`,
			data: { online: i % 2 === 0 }
		}));
		expect(await client.records('pings').putMany(records)).toEqual({ created: 1012, updated: 10 });
		expect(batches).toEqual([
			{ method: 'PUT', url: '/api/v1/organizations/org-a/extension/records/pings/keys', size: 500 },
			{ method: 'PUT', url: '/api/v1/organizations/org-a/extension/records/pings/keys', size: 500 },
			{ method: 'PUT', url: '/api/v1/organizations/org-a/extension/records/pings/keys', size: 22 }
		]);
	});

	it('sends nothing for an empty list', async () => {
		batches.length = 0;
		expect(await client.records('pings').putMany([])).toEqual({ created: 0, updated: 0 });
		expect(batches).toEqual([]);
	});
});

describe('ctx.api.findings and ctx.api.notify', () => {
	it('sends them where Atlas expects them', async () => {
		const seen: { method: string; url: string; body: unknown }[] = [];
		const server = createServer(async (req, res) => {
			let raw = '';
			for await (const chunk of req) raw += chunk;
			seen.push({ method: req.method!, url: req.url!, body: JSON.parse(raw) });
			res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ delivered: 2 }));
		});
		await new Promise<void>((resolve) => server.listen(0, resolve));
		const atlas = new AtlasClient({
			apiUrl: `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/v1`,
			token: 'atlasx_test',
			organizationId: 'org-a'
		});
		await atlas.findings.replace([{ asset_id: 'a', key: 'warranty', message: 'Ended' }]);
		expect(await atlas.notify({ key: 'k', title: 'Hello', user_ids: ['u'] })).toBe(2);
		server.close();
		expect(seen).toEqual([
			{
				method: 'PUT',
				url: '/api/v1/organizations/org-a/extension/findings',
				body: { findings: [{ asset_id: 'a', key: 'warranty', message: 'Ended' }] }
			},
			{
				method: 'POST',
				url: '/api/v1/organizations/org-a/extension/notices',
				body: { key: 'k', title: 'Hello', user_ids: ['u'] }
			}
		]);
	});
});
