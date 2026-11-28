import { z } from 'zod';
import { extensionManifestSchema } from './manifest.js';

/** Prints the JSON Schema of atlas-extension.json (editor completion and validation). */
const schema = z.toJSONSchema(extensionManifestSchema, { io: 'input', unrepresentable: 'any' });
process.stdout.write(
	`${JSON.stringify(
		{
			$id: 'https://registry.atlas-cmdb.com/schema/atlas-extension.schema.json',
			title: 'Atlas extension manifest',
			...schema
		},
		null,
		'\t'
	)}\n`
);
