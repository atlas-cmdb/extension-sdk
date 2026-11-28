import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

/**
 * `atlas-ext dev`: run the extension server locally with --watch, trusting a local Atlas.
 * In Atlas set `SECRET_EXTENSION_RUNTIME=dev` and
 * `SECRET_EXTENSION_DEV_ENDPOINTS={"<id>":"http://localhost:<port>"}`.
 */
export async function runDev(options: { root: string; port: number; entry?: string; atlas: string }) {
	const entry =
		options.entry ??
		['server/index.ts', 'server/index.js', 'server/index.mjs'].find((path) => existsSync(join(options.root, path)));
	if (!entry) throw new Error('No server entry: add server/index.ts or pass --entry');
	const keysUrl = `${options.atlas.replace(/\/$/, '')}/api/v1/extensions/keys`;
	console.log(`atlas-ext dev: ${entry} on http://localhost:${options.port}, trusting ${keysUrl}`);
	const child = spawn(process.execPath, ['--watch', entry], {
		cwd: options.root,
		stdio: 'inherit',
		env: { ...process.env, PORT: String(options.port), ATLAS_CORE_KEYS_URL: keysUrl }
	});
	await new Promise<void>((resolve) => child.on('exit', () => resolve()));
}
