import { z } from 'zod';
import { registryIndexSchema } from './registry.js';

/** Prints the JSON Schema of a registry index.json. */
const schema = z.toJSONSchema(registryIndexSchema, { io: 'input', unrepresentable: 'any' });
process.stdout.write(
	`${JSON.stringify(
		{
			$id: 'https://registry.atlas-cmdb.com/schema/atlas-index.schema.json',
			title: 'Atlas extension registry index',
			...schema
		},
		null,
		'\t'
	)}\n`
);
