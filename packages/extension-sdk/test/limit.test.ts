import { afterEach, describe, expect, it, vi } from 'vitest';
import { AtlasClient } from '../src/server.js';

const client = (patient: boolean) =>
	new AtlasClient({ apiUrl: 'http://atlas/api/v1', token: 't', organizationId: 'o', patient });
const limited = () =>
	new Response('{"code":"rate_limit_exceeded","title":"Rate limit exceeded"}', {
		status: 429,
		headers: { 'retry-after': '0' }
	});

afterEach(() => void vi.unstubAllGlobals());

describe('rate limits', () => {
	it('makes a background job wait and go on', async () => {
		const answers = [limited(), limited(), new Response('{"ok":true}')];
		const fetch = vi.fn(async () => answers.shift()!);
		vi.stubGlobal('fetch', fetch);
		expect(await client(true).post('changes', { ops: [] })).toEqual({ ok: true });
		expect(fetch).toHaveBeenCalledTimes(3);
	});

	it('tells a person at once', async () => {
		const fetch = vi.fn(async () => limited());
		vi.stubGlobal('fetch', fetch);
		await expect(client(false).get('assets')).rejects.toMatchObject({ status: 429 });
		expect(fetch).toHaveBeenCalledTimes(1);
	});
});
