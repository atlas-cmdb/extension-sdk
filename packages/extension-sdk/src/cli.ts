#!/usr/bin/env node
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { buildPackage } from './build.js';
import { checkManifest } from './manifest.js';
import {
	generatePublisherKey,
	keyIdOf,
	MANIFEST_FILE,
	packFiles,
	SIGNATURE_FILE,
	signFiles,
	unpackFiles,
	verifyFiles,
	type PackageSignature
} from './package.js';

const HELP = `atlas-ext — build and sign Atlas extension packages

Usage:
  atlas-ext keygen <name> [--out <dir>]          ed25519 publisher key: <name>.key (keep secret) and <name>.pub
  atlas-ext build [--image <ref@sha256:…>] [--key <file>] [--out <dir>]
                                                 bundle ui/, collect assets/, write <id>-<version>.atlasx
  atlas-ext sign <package.atlasx> --key <file>   (re)sign a package
  atlas-ext verify <package.atlasx> --pub <base64|file>
  atlas-ext validate                             check atlas-extension.json
  atlas-ext dev [--port 4100] [--atlas http://localhost:5173] [--entry server/index.ts]
                                                 run the server part locally against a dev Atlas
`;

function readKey(path: string | undefined) {
	if (!path) throw new Error('--key <file> is required');
	return readFileSync(path, 'utf8');
}

function readPublicKey(value: string | undefined) {
	if (!value) throw new Error('--pub <base64|file> is required');
	try {
		return readFileSync(value, 'utf8').trim();
	} catch {
		return value.trim();
	}
}

async function main(argv: string[]) {
	const [command, ...rest] = argv;
	const { values, positionals } = parseArgs({
		args: rest,
		allowPositionals: true,
		options: {
			out: { type: 'string' },
			image: { type: 'string' },
			key: { type: 'string' },
			pub: { type: 'string' },
			port: { type: 'string' },
			atlas: { type: 'string' },
			entry: { type: 'string' }
		}
	});

	switch (command) {
		case 'keygen': {
			const name = positionals[0];
			if (!name || !/^[a-z0-9-]+$/.test(name)) throw new Error('usage: atlas-ext keygen <name>');
			const out = resolve(values.out ?? '.');
			mkdirSync(out, { recursive: true });
			const key = generatePublisherKey();
			writeFileSync(join(out, `${name}.key`), key.privateKeyPem, { mode: 0o600, flag: 'wx' });
			writeFileSync(join(out, `${name}.pub`), `${key.publicKey}\n`, { flag: 'wx' });
			console.log(`wrote ${join(out, `${name}.key`)} (secret) and ${name}.pub`);
			console.log(`public key: ${key.publicKey}\nkey id:     ${key.keyId}`);
			return;
		}
		case 'build': {
			const result = await buildPackage({
				root: process.cwd(),
				image: values.image,
				privateKeyPem: values.key ? readKey(values.key) : undefined
			});
			const out = resolve(values.out ?? 'dist');
			mkdirSync(out, { recursive: true });
			const path = join(out, result.fileName);
			writeFileSync(path, result.archive);
			console.log(`${path}${values.key ? ' (signed)' : ' (unsigned)'}`);
			for (const file of result.files) console.log(`  ${file}`);
			return;
		}
		case 'sign': {
			const path = positionals[0];
			if (!path) throw new Error('usage: atlas-ext sign <package.atlasx> --key <file>');
			const files = await unpackFiles(readFileSync(path));
			files.delete(SIGNATURE_FILE);
			const manifest = JSON.parse(files.get(MANIFEST_FILE)?.toString('utf8') ?? 'null');
			if (!manifest?.publisher) throw new Error(`${MANIFEST_FILE} missing or without publisher`);
			const signature = signFiles(files, readKey(values.key), manifest.publisher);
			files.set(SIGNATURE_FILE, Buffer.from(JSON.stringify(signature, null, '\t')));
			writeFileSync(path, await packFiles(files));
			console.log(`signed ${path} as ${manifest.publisher} (key ${signature.keyId})`);
			return;
		}
		case 'verify': {
			const path = positionals[0];
			if (!path) throw new Error('usage: atlas-ext verify <package.atlasx> --pub <key>');
			const publicKey = readPublicKey(values.pub);
			const files = await unpackFiles(readFileSync(path));
			const raw = files.get(SIGNATURE_FILE);
			files.delete(SIGNATURE_FILE);
			if (!raw) throw new Error('package is not signed');
			const signature = JSON.parse(raw.toString('utf8')) as PackageSignature;
			const ok = verifyFiles(files, signature, publicKey);
			console.log(
				ok
					? `valid signature by ${signature.publisher} (key ${signature.keyId})`
					: `INVALID signature (package key ${signature.keyId}, given key ${keyIdOf(publicKey)})`
			);
			if (!ok) process.exitCode = 1;
			return;
		}
		case 'validate': {
			const raw = JSON.parse(readFileSync(join(process.cwd(), MANIFEST_FILE), 'utf8'));
			const checked = checkManifest(raw);
			if (checked.ok) console.log(`${MANIFEST_FILE} is valid`);
			else {
				console.error(checked.errors.join('\n'));
				process.exitCode = 1;
			}
			return;
		}
		case 'dev': {
			const { runDev } = await import('./dev.js');
			await runDev({
				root: process.cwd(),
				port: Number(values.port ?? 4100),
				entry: values.entry,
				atlas: values.atlas ?? 'http://localhost:5173'
			});
			return;
		}
		default:
			console.log(HELP);
			if (command && command !== 'help' && command !== '--help') process.exitCode = 1;
	}
}

main(process.argv.slice(2)).catch((error: Error) => {
	console.error(`atlas-ext: ${error.message}`);
	process.exitCode = 1;
});

