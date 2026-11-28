import { createHash, createPrivateKey, createPublicKey, sign, verify } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import semver from 'semver';
import { z } from 'zod';
import { checkManifest } from './manifest.js';
import {
	keyIdOf,
	MANIFEST_FILE,
	packageDigest,
	publicKeyFromRaw,
	rawPublicKey,
	SIGNATURE_FILE,
	unpackFiles,
	verifyFiles,
	type PackageSignature
} from './package.js';

/**
 * Registry index v1: a static `index.json` + `index.json.sig` that Atlas instances trust
 * through a key pinned for the registry. The signature covers
 * `atlas-index-v1\n<sha256 hex of the exact index.json bytes>`; Atlas verifies exactly this.
 *
 * A registry is a directory:
 *
 *   registry.json                       { "name": "atlas-cmdb" }
 *   publishers.json                     { "<publisher>": { "name": "…", "keys": ["<base64>"] } }
 *   packages/<id>/package.json          { "name", "description", "publisher", "homepage", "icon" }
 *   packages/<id>/<version>.json        version entries (`atlas-ext registry entry`)
 */

export const INDEX_FORMAT = 1;
export const INDEX_SIGNATURE_CONTEXT = 'atlas-index-v1\n';

const slug = z.string().regex(/^[a-z][a-z0-9]*(-[a-z0-9]+)*$/);
const sha256Hex = z.string().regex(/^[a-f0-9]{64}$/);

export const indexVersionSchema = z.object({
	version: z.string().refine((value) => semver.valid(value) === value, 'semantic version'),
	atlasApi: z.string().min(1).max(40),
	url: z.url(),
	sha256: sha256Hex,
	size: z.number().int().positive(),
	digest: sha256Hex,
	scopes: z.array(z.string()).max(50).default([]),
	image: z.string().optional(),
	lifecycle: z.array(z.string()).max(3).optional(),
	isolation: z.enum(['shared', 'per-organization']).optional(),
	published_at: z.string().optional(),
	yanked: z.boolean().optional()
});

export const indexPackageSchema = z.object({
	name: z.string().min(1).max(80),
	description: z.string().max(500).optional(),
	publisher: slug,
	homepage: z.url().optional(),
	icon: z.string().max(64).optional(),
	versions: z.array(indexVersionSchema).min(1).max(200)
});

export const registryIndexSchema = z.object({
	format: z.literal(INDEX_FORMAT),
	name: slug,
	serial: z.number().int().nonnegative(),
	generated_at: z.string(),
	expires_at: z.string(),
	publishers: z.record(slug, z.object({ name: z.string().optional(), keys: z.array(z.string()).max(10) })),
	packages: z.record(slug, indexPackageSchema)
});

export type IndexVersion = z.infer<typeof indexVersionSchema>;
export type IndexPackage = z.infer<typeof indexPackageSchema>;
export type RegistryIndex = z.infer<typeof registryIndexSchema>;
export type IndexSignature = { keyId: string; alg: 'ed25519'; signature: string };

export const indexDigest = (bytes: Buffer) => createHash('sha256').update(bytes).digest('hex');

/** The exact bytes Atlas fetches and the signature covers. */
export const serializeIndex = (index: RegistryIndex) => Buffer.from(`${JSON.stringify(index, null, '\t')}\n`);

export function signIndex(bytes: Buffer, privateKeyPem: string): IndexSignature {
	const privateKey = createPrivateKey(privateKeyPem);
	return {
		keyId: keyIdOf(rawPublicKey(createPublicKey(privateKey))),
		alg: 'ed25519',
		signature: sign(null, Buffer.from(INDEX_SIGNATURE_CONTEXT + indexDigest(bytes)), privateKey).toString('base64')
	};
}

export function verifyIndex(bytes: Buffer, signature: IndexSignature, publicKeyBase64: string): boolean {
	if (signature.alg !== 'ed25519' || signature.keyId !== keyIdOf(publicKeyBase64)) return false;
	try {
		return verify(
			null,
			Buffer.from(INDEX_SIGNATURE_CONTEXT + indexDigest(bytes)),
			publicKeyFromRaw(publicKeyBase64),
			Buffer.from(signature.signature, 'base64')
		);
	} catch {
		return false;
	}
}

/**
 * A version entry for a built package: verifies the manifest and, when publisher keys are
 * given, the package signature (a registry must never list a package its publisher did not sign).
 */
export async function versionEntry(
	archive: Buffer,
	options: { url: string; publisherKeys?: string[]; publishedAt?: string }
): Promise<{ id: string; publisher: string; entry: IndexVersion; manifest: Record<string, unknown> }> {
	const files = await unpackFiles(archive);
	const rawSignature = files.get(SIGNATURE_FILE);
	files.delete(SIGNATURE_FILE);
	const manifestFile = files.get(MANIFEST_FILE);
	if (!manifestFile) throw new Error(`package has no ${MANIFEST_FILE}`);
	const checked = checkManifest(JSON.parse(manifestFile.toString('utf8')));
	if (!checked.ok) throw new Error(`invalid manifest: ${checked.errors.join('; ')}`);
	const manifest = checked.manifest;
	if (options.publisherKeys) {
		if (!rawSignature) throw new Error('package is not signed');
		const signature = JSON.parse(rawSignature.toString('utf8')) as PackageSignature;
		if (signature.publisher !== manifest.publisher)
			throw new Error(`signed by ${signature.publisher}, manifest says ${manifest.publisher}`);
		if (!options.publisherKeys.some((key) => verifyFiles(files, signature, key)))
			throw new Error(`signature does not match a key of publisher ${manifest.publisher}`);
	}
	return {
		id: manifest.id,
		publisher: manifest.publisher,
		manifest: manifest as unknown as Record<string, unknown>,
		entry: {
			version: manifest.version,
			atlasApi: manifest.atlasApi,
			url: options.url,
			sha256: createHash('sha256').update(archive).digest('hex'),
			size: archive.length,
			digest: packageDigest(files),
			scopes: manifest.scopes,
			...(manifest.image ? { image: manifest.image } : {}),
			...(manifest.lifecycle.length ? { lifecycle: manifest.lifecycle } : {}),
			...(manifest.runtime.isolation !== 'shared' ? { isolation: manifest.runtime.isolation } : {}),
			published_at: options.publishedAt ?? new Date().toISOString()
		}
	};
}

const readJson = (path: string) => JSON.parse(readFileSync(path, 'utf8')) as unknown;

/** Assemble the index from a registry directory. Serial: seconds since the epoch. */
export function buildIndex(
	dir: string,
	options: { name?: string; expiresInDays?: number; now?: Date } = {}
): RegistryIndex {
	const now = options.now ?? new Date();
	const meta = existsSync(join(dir, 'registry.json'))
		? (readJson(join(dir, 'registry.json')) as { name?: string })
		: {};
	const name = options.name ?? meta.name;
	if (!name) throw new Error('registry name missing: add registry.json { "name": … } or pass --name');
	const publishers = existsSync(join(dir, 'publishers.json'))
		? (readJson(join(dir, 'publishers.json')) as RegistryIndex['publishers'])
		: {};
	const packages: RegistryIndex['packages'] = {};
	const root = join(dir, 'packages');
	for (const id of existsSync(root) ? readdirSync(root).sort() : []) {
		const folder = join(root, id);
		if (!statSync(folder).isDirectory()) continue;
		const info = readJson(join(folder, 'package.json')) as Omit<IndexPackage, 'versions'>;
		const versions = readdirSync(folder)
			.filter((file) => file !== 'package.json' && file.endsWith('.json'))
			.map((file) => indexVersionSchema.parse(readJson(join(folder, file))))
			.sort((a, b) => semver.rcompare(a.version, b.version));
		if (!publishers[info.publisher]) throw new Error(`${id}: publisher ${info.publisher} is not in publishers.json`);
		packages[id] = { ...info, versions };
	}
	const expires = new Date(now.getTime() + (options.expiresInDays ?? 30) * 24 * 60 * 60 * 1000);
	return registryIndexSchema.parse({
		format: INDEX_FORMAT,
		name,
		serial: Math.floor(now.getTime() / 1000),
		generated_at: now.toISOString(),
		expires_at: expires.toISOString(),
		publishers,
		packages
	});
}
