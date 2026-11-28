import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { AddressInfo } from 'node:net';
import { createServer, type Server } from 'node:http';
import { AtlasApiError, AtlasClient } from '../src/server.js';
import { coreScopesOf, isAgentScope } from '../src/manifest.js';

/** A fake Atlas: a job is queued, runs for two polls, then succeeds with two result pages. */
let api: Server;
let client: AtlasClient;
const requests: { method: string; url: string; body?: any }[] = [];
let polls = 0;
let outcome: 'succeeded' | 'failed' = 'succeeded';

const job = (status: string) => ({
	id: 'job-1',
	action: 'net.ping',
	status,
	tags: ['dc1'],
	agent: status === 'queued' ? null : { id: 'a1', name: 'ams-1' },
	summary: status === 'succeeded' ? { online: 2 } : null,
	error: status === 'failed' ? '10.0.0.0/24 is outside the allowed networks' : null,
	result_count: 2,
	created_at: '2026-11-28T10:00:00Z',
	claimed_at: null,
	finished_at: null
});

beforeAll(async () => {
	api = createServer(async (req, res) => {
		let raw = '';
		for await (const chunk of req) raw += chunk;
		requests.push({ method: req.method!, url: req.url!, body: raw ? JSON.parse(raw) : undefined });
		const send = (status: number, body: unknown) =>
			res.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(body));
		const path = req.url!.replace('/api/v1/organizations/org-a/', '');
		if (req.method === 'POST' && path === 'agent/jobs') {
			if (requests.at(-1)!.body.action === 'snmp.walk')
				return send(409, { code: 'agent_unavailable', detail: 'No agent with tags dc9 is registered' });
			return send(201, job('queued'));
		}
		if (path === 'agent/jobs/job-1') return send(200, job(++polls < 3 ? 'running' : outcome));
		if (path.startsWith('agent/jobs/job-1/results?cursor=0'))
			return send(200, { data: [{ ip: '10.0.0.1', online: true }], next_cursor: '1', finished: true });
		if (path.startsWith('agent/jobs/job-1/results?cursor=1'))
			return send(200, { data: [{ ip: '10.0.0.2', online: true }], next_cursor: null, finished: true });
		if (path === 'agent/jobs/job-1/cancel') return send(200, job('cancelled'));
		send(404, { code: 'not_found' });
	});
	await new Promise<void>((resolve) => api.listen(0, resolve));
	client = new AtlasClient({
		apiUrl: `http://127.0.0.1:${(api.address() as AddressInfo).port}/api/v1`,
		token: 'atlasx_test',
		organizationId: 'org-a'
	});
});

afterAll(() => api.close());

describe('ctx.api.agents', () => {
	it('runs a job: create (waiting), poll until finished, collect every result page', async () => {
		const { job: done, results } = await client.agents.run<{ ip: string }>(
			'net.ping',
			{ targets: ['10.0.0.0/30'] },
			{ tags: ['dc1'], pollMs: 10 }
		);
		expect(done).toMatchObject({ status: 'succeeded', summary: { online: 2 } });
		expect(results.map((result) => result.ip)).toEqual(['10.0.0.1', '10.0.0.2']);
		expect(requests[0]).toMatchObject({
			method: 'POST',
			body: { action: 'net.ping', params: { targets: ['10.0.0.0/30'] }, tags: ['dc1'], wait_seconds: 25 }
		});
	});

	it('throws when the job fails or Atlas refuses it', async () => {
		polls = 0;
		outcome = 'failed';
		await expect(client.agents.run('net.ping', { targets: ['10.0.0.0/24'] }, { pollMs: 10 })).rejects.toMatchObject({
			status: 502,
			code: 'agent_job_failed',
			message: expect.stringContaining('outside the allowed networks')
		});
		await expect(client.agents.create('snmp.walk', {}, { tags: ['dc9'] })).rejects.toBeInstanceOf(AtlasApiError);
		expect(await client.agents.cancel('job-1')).toMatchObject({ status: 'cancelled' });
	});

	it('accepts agent scopes in manifests, apart from core scopes', () => {
		expect(isAgentScope('agent:redfish.get')).toBe(true);
		expect(isAgentScope('agent:credentials')).toBe(true);
		expect(isAgentScope('agent:exec')).toBe(false);
		expect(coreScopesOf(['asset:read', 'agent:net.ping'])).toEqual(['asset:read']);
	});
});
