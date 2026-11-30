import { describe, expect, it } from 'vitest';
import { mkdtempSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
	buildPackage,
	checkManifest,
	generatePublisherKey,
	packageDigest,
	packFiles,
	SIGNATURE_FILE,
	signFiles,
	unpackFiles,
	verifyFiles
} from '../src/index.js';

const manifest = {
	id: 'hello',
	name: 'Hello',
	version: '1.0.0',
	publisher: 'acme',
	atlasApi: '^1.0'
};

describe('package digest', () => {
	it('matches the reference vector Atlas verifies against', () => {
		// same vector as Atlas core's package.test.ts
		const files = new Map([
			['atlas-extension.json', Buffer.from('{"id":"x"}')],
			['ui/index.mjs', Buffer.from('export {}')]
		]);
		expect(packageDigest(files)).toBe(
			'cf5995119b94f1189dfc3b3c3d1642b760e0d2622dc75523c202c43560c6d867'
		);
	});
});

describe('sign and verify', () => {
	it('round-trips through a packed archive', async () => {
		const key = generatePublisherKey();
		const files = new Map([
			['atlas-extension.json', Buffer.from(JSON.stringify(manifest))],
			['assets/icon.svg', Buffer.from('<svg/>')]
		]);
		const signature = signFiles(files, key.privateKeyPem, 'acme');
		files.set(SIGNATURE_FILE, Buffer.from(JSON.stringify(signature)));
		const unpacked = await unpackFiles(await packFiles(files));
		unpacked.delete(SIGNATURE_FILE);
		expect(verifyFiles(unpacked, signature, key.publicKey)).toBe(true);
		unpacked.set('assets/icon.svg', Buffer.from('<svg onload=x/>'));
		expect(verifyFiles(unpacked, signature, key.publicKey)).toBe(false);
		expect(verifyFiles(files, signature, generatePublisherKey().publicKey)).toBe(false);
	});

	it('packs deterministically', async () => {
		const files = new Map([['b', Buffer.from('2')], ['a', Buffer.from('1')]]);
		expect((await packFiles(files)).equals(await packFiles(new Map([...files].reverse())))).toBe(true);
	});
});

describe('buildPackage', () => {
	it('packs manifest and assets, applies --image and signs', async () => {
		const root = mkdtempSync(join(tmpdir(), 'atlas-ext-test-'));
		writeFileSync(join(root, 'atlas-extension.json'), JSON.stringify(manifest));
		mkdirSync(join(root, 'assets'));
		writeFileSync(join(root, 'assets', 'icon.svg'), '<svg/>');
		const key = generatePublisherKey();
		const image = `ghcr.io/acme/hello@sha256:${'b'.repeat(64)}`;
		const result = await buildPackage({ root, image, privateKeyPem: key.privateKeyPem, skipUi: true });
		expect(result.fileName).toBe('hello-1.0.0.atlasx');
		expect(result.files).toEqual(['assets/icon.svg', 'atlas-extension.json', 'signature.json']);
		expect(result.manifest.image).toBe(image);
	});

	it('refuses an invalid manifest', async () => {
		const root = mkdtempSync(join(tmpdir(), 'atlas-ext-test-'));
		writeFileSync(join(root, 'atlas-extension.json'), JSON.stringify({ ...manifest, id: 'Bad Id' }));
		await expect(buildPackage({ root, skipUi: true })).rejects.toThrow(/Invalid atlas-extension.json/);
	});

	it('refuses UI contributions without a UI entry', async () => {
		const root = mkdtempSync(join(tmpdir(), 'atlas-ext-test-'));
		writeFileSync(
			join(root, 'atlas-extension.json'),
			JSON.stringify({
				...manifest,
				contributes: { widgets: [{ id: 'hi', title: 'Hi', element: 'hello-card', sizes: ['1x1'] }] }
			})
		);
		await expect(buildPackage({ root, skipUi: true })).rejects.toThrow(/no ui\/index/);
	});
});

describe('manifest', () => {
	it('is the same rule set Atlas applies', () => {
		expect(checkManifest(manifest).ok).toBe(true);
		expect(checkManifest({ ...manifest, scopes: ['deletion:review'] }).ok).toBe(false);
	});
});

describe('import contribution', () => {
	const withImport = (element: string, columns: unknown[]) =>
		checkManifest({ ...manifest, atlasApi: '^1.3', contributes: { import: { element, columns } } });
	const errors = (result: ReturnType<typeof checkManifest>) => (result.ok ? [] : result.errors);

	it('takes columns and a planner element of the package', () => {
		expect(
			withImport('hello-import', [
				{ name: 'rack', description: 'Rack name', aliases: ['rack_name'], text: true },
				{ name: 'face', description: 'Face', options: ['front', 'back'] }
			]).ok
		).toBe(true);
		expect(errors(withImport('other-import', [{ name: 'a', description: 'A' }]))).toEqual([
			'contributes: element "other-import" must start with "hello-"'
		]);
		expect(withImport('hello-import', []).ok).toBe(false);
	});

	it('refuses a name or alias used twice, compared like sheet headers', () => {
		expect(
			errors(
				withImport('hello-import', [
					{ name: 'rack', description: 'R' },
					{ name: 'rack_name', description: 'N', aliases: ['Rack'] }
				])
			)
		).toEqual(['contributes.import.columns: a name or alias is used twice']);
	});

	it('needs a UI entry for the planner', async () => {
		const root = mkdtempSync(join(tmpdir(), 'atlas-ext-test-'));
		writeFileSync(
			join(root, 'atlas-extension.json'),
			JSON.stringify({
				...manifest,
				contributes: { import: { element: 'hello-import', columns: [{ name: 'a', description: 'A' }] } }
			})
		);
		await expect(buildPackage({ root, skipUi: true })).rejects.toThrow(/no ui\/index/);
	});
});

describe('runtime isolation', () => {
	const base = { id: 'probe', name: 'Probe', version: '1.0.0', publisher: 'acme', atlasApi: '^1.0' };
	it('defaults to shared and needs an image for per-organisation containers', () => {
		const shared = checkManifest(base);
		expect(shared.ok && shared.manifest.runtime.isolation).toBe('shared');
		const isolated = checkManifest({ ...base, runtime: { isolation: 'per-organization' } });
		expect(isolated.ok ? [] : isolated.errors).toContain('image: required with runtime.isolation per-organization');
		const bad = checkManifest({ ...base, runtime: { isolation: 'per-user' } });
		expect(bad.ok).toBe(false);
	});
});
