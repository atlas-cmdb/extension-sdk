import {
	createHash,
	createPrivateKey,
	createPublicKey,
	generateKeyPairSync,
	sign,
	verify,
	type KeyObject
} from 'node:crypto';
import { gunzipSync, gzipSync } from 'node:zlib';
import { Readable } from 'node:stream';
import { extract, pack } from 'tar-stream';

/**
 * The `.atlasx` package format: a gzipped tar with `atlas-extension.json`, `ui/**`,
 * `assets/**` and `signature.json`. The signature covers a digest over every other entry;
 * the manifest pins the server image by digest, so one signature covers the whole extension.
 * Atlas verifies exactly this (`digest` and the `atlasx-v1` signing context).
 */

export const MANIFEST_FILE = 'atlas-extension.json';
export const SIGNATURE_FILE = 'signature.json';
export const SIGNATURE_CONTEXT = 'atlasx-v1\n';

export type PackageSignature = {
	publisher: string;
	keyId: string;
	alg: 'ed25519';
	digest: string;
	signature: string;
};

const sha256 = (data: Buffer | string) => createHash('sha256').update(data).digest('hex');

/** sha256 over the sorted `<path>\t<sha256>` lines of every entry except the signature. */
export function packageDigest(files: Map<string, Buffer>): string {
	const lines = [...files.keys()]
		.filter((path) => path !== SIGNATURE_FILE)
		.sort()
		.map((path) => `${path}\t${sha256(files.get(path)!)}\n`)
		.join('');
	return sha256(lines);
}

/** Key id of a raw ed25519 public key (base64): first 16 hex chars of its sha256. */
export const keyIdOf = (publicKeyBase64: string) =>
	sha256(Buffer.from(publicKeyBase64, 'base64')).slice(0, 16);

/** Raw 32-byte ed25519 public key, base64 (the form Atlas pins). */
export function rawPublicKey(key: KeyObject): string {
	const jwk = key.export({ format: 'jwk' });
	if (jwk.crv !== 'Ed25519' || !jwk.x) throw new Error('not an ed25519 key');
	return Buffer.from(jwk.x, 'base64url').toString('base64');
}

export function publicKeyFromRaw(publicKeyBase64: string): KeyObject {
	const raw = Buffer.from(publicKeyBase64, 'base64');
	if (raw.length !== 32) throw new Error('ed25519 public keys are 32 bytes');
	return createPublicKey({
		key: { kty: 'OKP', crv: 'Ed25519', x: raw.toString('base64url') },
		format: 'jwk'
	});
}

export function generatePublisherKey(): { privateKeyPem: string; publicKey: string; keyId: string } {
	const { privateKey, publicKey } = generateKeyPairSync('ed25519');
	const raw = rawPublicKey(publicKey);
	return {
		privateKeyPem: privateKey.export({ format: 'pem', type: 'pkcs8' }).toString(),
		publicKey: raw,
		keyId: keyIdOf(raw)
	};
}

export function signFiles(
	files: Map<string, Buffer>,
	privateKeyPem: string,
	publisher: string
): PackageSignature {
	const privateKey = createPrivateKey(privateKeyPem);
	const publicKey = rawPublicKey(createPublicKey(privateKey));
	const digest = packageDigest(files);
	return {
		publisher,
		keyId: keyIdOf(publicKey),
		alg: 'ed25519',
		digest,
		signature: sign(null, Buffer.from(SIGNATURE_CONTEXT + digest), privateKey).toString('base64')
	};
}

export function verifyFiles(
	files: Map<string, Buffer>,
	signature: PackageSignature,
	publicKeyBase64: string
): boolean {
	const digest = packageDigest(files);
	if (signature.alg !== 'ed25519' || signature.digest !== digest) return false;
	if (signature.keyId !== keyIdOf(publicKeyBase64)) return false;
	try {
		return verify(
			null,
			Buffer.from(SIGNATURE_CONTEXT + digest),
			publicKeyFromRaw(publicKeyBase64),
			Buffer.from(signature.signature, 'base64')
		);
	} catch {
		return false;
	}
}

/** Deterministic tar.gz: sorted entries, fixed mtime and mode. */
export async function packFiles(files: Map<string, Buffer>): Promise<Buffer> {
	const tar = pack();
	for (const path of [...files.keys()].sort())
		tar.entry({ name: path, mode: 0o644, mtime: new Date(0), uid: 0, gid: 0 }, files.get(path)!);
	tar.finalize();
	const chunks: Buffer[] = [];
	for await (const chunk of tar) chunks.push(chunk as Buffer);
	return gzipSync(Buffer.concat(chunks), { level: 9 });
}

export async function unpackFiles(archive: Buffer): Promise<Map<string, Buffer>> {
	const files = new Map<string, Buffer>();
	const extractor = extract();
	const done = new Promise<void>((resolve, reject) => {
		extractor.on('entry', (header, stream, next) => {
			const chunks: Buffer[] = [];
			stream.on("data", (chunk: unknown) => chunks.push(chunk as Buffer));
			stream.on('end', () => {
				if (header.type === 'file') files.set(header.name.replace(/^\.\//, ''), Buffer.concat(chunks));
				next();
			});
		});
		extractor.on('finish', resolve);
		extractor.on('error', reject);
	});
	Readable.from(gunzipSync(archive)).pipe(extractor);
	await done;
	return files;
}
