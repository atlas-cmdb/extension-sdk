import { describe, expect, it } from 'vitest';
import { createPrivateKey, createPublicKey } from 'node:crypto';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { generatePublisherKey, MANIFEST_FILE, packFiles, rawPublicKey, SIGNATURE_FILE, signFiles } from '../src/package.js';
import { buildIndex, indexDigest, serializeIndex, signIndex, verifyIndex, versionEntry } from '../src/registry.js';

// Same vector as Atlas core (src/lib/server/extensions/registry/format.test.ts): seed 32 × 0x07.
const SEED_KEY = createPrivateKey({
	key: Buffer.concat([Buffer.from('302e020100300506032b657004220420', 'hex'), Buffer.alloc(32, 7)]),
	format: 'der',
	type: 'pkcs8'
});
const VECTOR = {
	pub: '6kpsY+KcUgq+9VB7Ey7F+ZVHdq6+vnuSQh7qaRRG0iw=',
	keyId: 'fe812c12f3ab4ce6',
	bytes:
		'{"format":1,"name":"vector","serial":1,"generated_at":"2026-11-30T00:00:00Z","expires_at":"2099-01-01T00:00:00Z","publishers":{},"packages":{}}\n',
	digest: '3870dadc22d6f7f446b0340127993497cac451827cf5d66c448c8ed9f3aa5156',
	signature: 'qPIc6uQOlYcXMyF4BdrfJURVs4aomF326C/eRNqb+gp4/Iz+C/4GcUp0UQ3eTY5SqReVxyU8D4A3bPpWP0k8Aw=='
};

const manifest = {
	id: 'ip-address',
	name: 'IP addresses',
	version: '1.2.0',
	publisher: 'datalab',
	atlasApi: '^1.0',
	image: `ghcr.io/atlas-cmdb/ip-address@sha256:${'a'.repeat(64)}`,
	scopes: ['asset:read'],
	functions: [{ name: 'subnets' }],
	lifecycle: ['install'],
	runtime: { isolation: 'per-organization' }
};

async function signedPackage(key: ReturnType<typeof generatePublisherKey>, publisher = 'datalab') {
	const files = new Map([
		[MANIFEST_FILE, Buffer.from(JSON.stringify(manifest))],
		['ui/index.mjs', Buffer.from('export {}')]
	]);
	files.set(SIGNATURE_FILE, Buffer.from(JSON.stringify(signFiles(files, key.privateKeyPem, publisher))));
	return packFiles(files);
}

describe('registry index', () => {
	it('signs exactly like the reference vector Atlas verifies', () => {
		const bytes = Buffer.from(VECTOR.bytes);
		const pem = SEED_KEY.export({ format: 'pem', type: 'pkcs8' }).toString();
		expect(rawPublicKey(createPublicKey(SEED_KEY))).toBe(VECTOR.pub);
		expect(indexDigest(bytes)).toBe(VECTOR.digest);
		expect(signIndex(bytes, pem)).toEqual({ keyId: VECTOR.keyId, alg: 'ed25519', signature: VECTOR.signature });
		expect(verifyIndex(bytes, signIndex(bytes, pem), VECTOR.pub)).toBe(true);
		expect(verifyIndex(Buffer.from(`${VECTOR.bytes} `), signIndex(bytes, pem), VECTOR.pub)).toBe(false);
	});

	it('makes a verified version entry and builds a signed index from a registry directory', async () => {
		const publisher = generatePublisherKey();
		const archive = await signedPackage(publisher);
		const { id, entry } = await versionEntry(archive, {
			url: 'https://github.com/atlas-cmdb/extensions/releases/download/ip-address-v1.2.0/ip-address-1.2.0.atlasx',
			publisherKeys: [publisher.publicKey],
			publishedAt: '2026-11-30T00:00:00Z'
		});
		expect(id).toBe('ip-address');
		expect(entry).toMatchObject({ version: '1.2.0', size: archive.length, scopes: ['asset:read'], lifecycle: ['install'], isolation: 'per-organization' });
		await expect(versionEntry(archive, { url: 'https://x/y', publisherKeys: [generatePublisherKey().publicKey] })).rejects.toThrow(
			/signature/
		);

		const dir = mkdtempSync(join(tmpdir(), 'registry-'));
		writeFileSync(join(dir, 'registry.json'), JSON.stringify({ name: 'test' }));
		writeFileSync(join(dir, 'publishers.json'), JSON.stringify({ datalab: { name: 'Datalab', keys: [publisher.publicKey] } }));
		mkdirSync(join(dir, 'packages', 'ip-address'), { recursive: true });
		writeFileSync(
			join(dir, 'packages', 'ip-address', 'package.json'),
			JSON.stringify({ name: 'IP addresses', publisher: 'datalab' })
		);
		writeFileSync(join(dir, 'packages', 'ip-address', '1.2.0.json'), JSON.stringify(entry));
		writeFileSync(join(dir, 'packages', 'ip-address', '1.0.0.json'), JSON.stringify({ ...entry, version: '1.0.0' }));
		const now = new Date('2026-11-30T12:00:00Z');
		const index = buildIndex(dir, { now, expiresInDays: 7 });
		expect(index).toMatchObject({
			name: 'test',
			serial: Math.floor(now.getTime() / 1000),
			expires_at: '2026-12-07T12:00:00.000Z'
		});
		expect(index.packages['ip-address']!.versions.map((version) => version.version)).toEqual(['1.2.0', '1.0.0']);

		const registryKey = generatePublisherKey();
		const bytes = serializeIndex(index);
		expect(verifyIndex(bytes, signIndex(bytes, registryKey.privateKeyPem), registryKey.publicKey)).toBe(true);
	});
});
