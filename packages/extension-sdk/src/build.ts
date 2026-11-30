import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { checkManifest, type ExtensionManifest } from './manifest.js';
import { MANIFEST_FILE, packFiles, SIGNATURE_FILE, signFiles } from './package.js';

/**
 * `atlas-ext build`: bundle the UI as custom elements, collect assets, validate the manifest
 * and write `<id>-<version>.atlasx` (optionally signed).
 *
 * Project layout:
 *   atlas-extension.json
 *   ui/index.ts|js     entry that imports the elements (Svelte files compile as custom elements)
 *   assets/**          icons, images
 */

export type BuildOptions = {
	root: string;
	/** pinned image (`registry/name@sha256:…`), overrides `image` in the manifest */
	image?: string;
	/** ed25519 private key (PKCS8 PEM) to sign with */
	privateKeyPem?: string;
	/** skip the UI bundle (tests, UI-less packages) */
	skipUi?: boolean;
};

export type BuildResult = { manifest: ExtensionManifest; archive: Buffer; fileName: string; files: string[] };

function walk(dir: string): string[] {
	if (!existsSync(dir)) return [];
	return readdirSync(dir).flatMap((name) => {
		const path = join(dir, name);
		return statSync(path).isDirectory() ? walk(path) : [path];
	});
}

const toPosix = (path: string) => path.split(sep).join('/');

export function readManifest(root: string, image?: string): ExtensionManifest {
	const raw = JSON.parse(readFileSync(join(root, MANIFEST_FILE), 'utf8')) as Record<string, unknown>;
	if (image) raw.image = image;
	const checked = checkManifest(raw);
	if (!checked.ok) throw new Error(`Invalid ${MANIFEST_FILE}:\n  ${checked.errors.join('\n  ')}`);
	return checked.manifest;
}

/**
 * Import a build tool from the extension project, not from wherever the SDK is installed
 * (a linked SDK has its own node_modules; two Vite copies do not mix).
 */
async function importFromProject<T>(root: string, name: string): Promise<T> {
	for (let dir = resolve(root); ; dir = dirname(dir)) {
		const candidate = join(dir, 'node_modules', name);
		if (existsSync(join(candidate, 'package.json'))) {
			const pkg = JSON.parse(readFileSync(join(candidate, 'package.json'), 'utf8'));
			const pick = (entry: unknown): string | undefined =>
				typeof entry === 'string'
					? entry
					: entry && typeof entry === 'object'
						? pick((entry as Record<string, unknown>).import ?? (entry as Record<string, unknown>).default)
						: undefined;
			const exported = pkg.exports && typeof pkg.exports === 'object' && '.' in pkg.exports ? pkg.exports['.'] : pkg.exports;
			const entry = pick(exported) ?? pkg.module ?? pkg.main ?? 'index.js';
			return (await import(pathToFileURL(join(candidate, entry)).href)) as T;
		}
		if (dirname(dir) === dir) break;
	}
	return (await import(name)) as T;
}

async function bundleUi(root: string, outDir: string) {
	const entry = ['ui/index.ts', 'ui/index.js'].map((path) => join(root, path)).find(existsSync);
	if (!entry) return false;
	// optional peers: typed locally so the SDK builds without them installed
	let vite: { build(config: Record<string, unknown>): Promise<unknown> };
	let svelte: { svelte(options: Record<string, unknown>): unknown };
	try {
		vite = await importFromProject<typeof vite>(root, 'vite');
		svelte = await importFromProject<typeof svelte>(root, '@sveltejs/vite-plugin-svelte');
	} catch {
		throw new Error('Building the UI needs vite, svelte and @sveltejs/vite-plugin-svelte as dev dependencies');
	}
	await vite.build({
		root,
		configFile: false,
		logLevel: 'warn',
		plugins: [svelte.svelte({ compilerOptions: { customElement: true } })],
		build: {
			outDir,
			emptyOutDir: true,
			// lib mode leaves ES output unminified by default; packages ship to browsers
			minify: true,
			target: 'es2022',
			lib: { entry, formats: ['es'], fileName: () => 'index.mjs' },
			rollupOptions: {
				output: {
					chunkFileNames: 'chunks/[name]-[hash].mjs',
					assetFileNames: 'static/[name]-[hash][extname]'
				}
			}
		}
	});
	return true;
}

export async function buildPackage(options: BuildOptions): Promise<BuildResult> {
	const manifest = readManifest(options.root, options.image);
	const files = new Map<string, Buffer>();
	files.set(MANIFEST_FILE, Buffer.from(`${JSON.stringify(manifest, null, '\t')}\n`));

	if (!options.skipUi) {
		const outDir = mkdtempSync(join(tmpdir(), 'atlas-ext-ui-'));
		try {
			if (await bundleUi(options.root, outDir))
				for (const path of walk(outDir))
					files.set(`ui/${toPosix(relative(outDir, path))}`, readFileSync(path));
		} finally {
			rmSync(outDir, { recursive: true, force: true });
		}
	}
	for (const path of walk(join(options.root, 'assets')))
		files.set(`assets/${toPosix(relative(join(options.root, 'assets'), path))}`, readFileSync(path));

	const contributesUi =
		(manifest.contributes.pages?.length ?? 0) +
			(manifest.contributes.assetTabs?.length ?? 0) +
			(manifest.contributes.widgets?.length ?? 0) +
			(manifest.contributes.settingsPanel ? 1 : 0) +
			(manifest.contributes.assetSection ? 1 : 0) +
			(manifest.contributes.addAssetSection ? 1 : 0) +
			(manifest.contributes.import ? 1 : 0) >
		0;
	if (contributesUi && !files.has('ui/index.mjs'))
		throw new Error('The manifest contributes UI but there is no ui/index.ts or ui/index.js');

	if (options.privateKeyPem)
		files.set(
			SIGNATURE_FILE,
			Buffer.from(JSON.stringify(signFiles(files, options.privateKeyPem, manifest.publisher), null, '\t'))
		);

	return {
		manifest,
		archive: await packFiles(files),
		fileName: `${manifest.id}-${manifest.version}.atlasx`,
		files: [...files.keys()].sort()
	};
}
