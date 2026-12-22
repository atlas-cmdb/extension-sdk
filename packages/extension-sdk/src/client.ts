/**
 * Client for the Atlas API from inside an extension, authenticated with the invocation token
 * of the current call. Paths are relative to the organisation:
 * `ctx.api.get('assets', { category })` → `GET /api/v1/organizations/<org>/assets?category=…`.
 */

export class AtlasApiError extends Error {
	constructor(
		readonly status: number,
		readonly code: string,
		message: string
	) {
		super(message);
	}
}

type Query = Record<string, string | number | boolean | undefined | null>;

export type ExtensionRecord<T = Record<string, unknown>> = {
	id: string;
	key: string | null;
	data: T;
	created_at: string;
	updated_at: string;
};

export type AgentJobStatus = 'queued' | 'running' | 'succeeded' | 'failed' | 'cancelled' | 'expired';

export type AgentJob = {
	id: string;
	action: string;
	status: AgentJobStatus;
	tags: string[];
	agent: { id: string; name: string } | null;
	summary: Record<string, unknown> | null;
	error: string | null;
	result_count: number;
	created_at: string;
	claimed_at: string | null;
	finished_at: string | null;
};

export type AgentJobInput = {
	/** only agents with all of these tags (e.g. a site) run the job */
	tags?: string[];
	/** a credential of the organisation (needs `agent:credentials`), or `local:<name>` */
	credential?: string;
	/** how long the agent may work on it (10–3600 s, default 300) */
	timeoutSeconds?: number;
	/**
	 * Polled readings nobody needs in the job history: Atlas deletes the job once its results
	 * are read (or 10 minutes after it finished).
	 */
	ephemeral?: boolean;
};

export type Member = {
	id: string;
	given_name: string | null;
	family_name: string | null;
	email: string;
	picture: string | null;
	role: string;
};

const FINISHED: AgentJobStatus[] = ['succeeded', 'failed', 'cancelled', 'expired'];
/** Records per `PUT records/<collection>/keys` (Atlas accepts at most 500). */
const RECORD_BATCH = 500;
const sleep = (ms: number, signal?: AbortSignal) =>
	new Promise<void>((resolve, reject) => {
		const timer = setTimeout(resolve, ms);
		signal?.addEventListener('abort', () => (clearTimeout(timer), reject(signal.reason)), { once: true });
	});

/** Critical data columns of an asset; `null` clears one. */
export type CriticalData = {
	lifecycle?: string | null;
	criticality?: string | null;
	environment?: string | null;
	data_classification?: string | null;
	owner_user_id?: string | null;
	owner_team_id?: string | null;
};

export type ChangeOp =
	| ({ op: 'asset.create'; ref: string; name: string; category_id: string; state?: string; icon?: string; description?: string; values?: Record<string, unknown> } & CriticalData)
	| ({ op: 'asset.update'; asset: string; name?: string; state?: string; icon?: string; description?: string; category_id?: string; values?: Record<string, unknown> } & CriticalData)
	| { op: 'asset.delete'; asset: string }
	| { op: 'expect'; asset: string; revision: number }
	| { op: 'relation.put'; source: string; target: string; type: string; key?: string; properties?: Record<string, unknown> }
	| { op: 'relation.delete'; source: string; type: string; key?: string; target?: string }
	| { op: 'group.put'; source: string; type: string; label: string; min_healthy?: number; members: { target?: string; key?: string }[] }
	| { op: 'group.delete'; source: string; type: string; label: string };

export type ChangeRequest = { label?: string; reason?: string; reverts?: string; ops: ChangeOp[] };
export type ChangeResult = { change_id: string; refs: Record<string, string>; revisions: Record<string, number> };

export type ReconcileItem = {
	external_id?: string;
	category: string;
	identifiers?: Record<string, string | number | boolean>;
	name?: string;
	create_name?: string;
	description?: string | null;
	state?: string;
	data?: Record<string, unknown>;
	critical?: Record<string, unknown>;
};

export type ReconcileResult = {
	change_id: string;
	items: (
		| { status: 'ambiguous' }
		/** removed in Atlas while the source still reports it; it stays removed */
		| { status: 'deleted'; asset_id: string }
		| { status: 'created' | 'updated' | 'unchanged'; asset_id: string; name: string; skipped_fields?: string[] }
	)[];
};

export type Finding = { asset_id: string; key: string; message: string };
export type Notice = {
	key: string;
	title: string;
	asset_id?: string;
	/** a page of the extension to open, such as `contracts` */
	path?: string;
	user_ids?: string[];
	/** also the owner of `asset_id` and the members of its owner team */
	owners?: boolean;
};

export type AssetComparison = {
	op: 'eq' | 'ne' | 'in' | 'lt' | 'lte' | 'gt' | 'gte' | 'between' | 'contains' | 'empty';
	value?: string | number | boolean | (string | number | boolean)[];
};
export type AssetFilter =
	| { and: AssetFilter[] }
	| { or: AssetFilter[] }
	| { not: AssetFilter }
	| ({ column: string } & AssetComparison)
	| ({ field: string } & AssetComparison)
	| { within: string }
	| { relation: string; direction?: 'out' | 'in' | 'any'; to?: AssetFilter }
	| { tag: string }
	| { finding: string }
	| { changed_since: string }
	| { changed_within_days: number };
export type SavedView = {
	id: string;
	name: string;
	description: string | null;
	visibility: 'PERSONAL' | 'TEAM' | 'ORGANIZATION';
	definition: { filter?: AssetFilter; columns: string[]; sort: AssetQuery['sort'] };
};
export type AssetQuery = {
	filter?: AssetFilter;
	sort?: { by: 'updated_at' | 'created_at' | 'name'; direction?: 'asc' | 'desc' };
	limit?: number;
	cursor?: string;
	count?: boolean;
	include_deleted?: boolean;
};

export type PackageQuery = {
	ids?: string[];
	/** an asset and everything that points at it through `via` relations (names or keys), recursively */
	around?: { asset: string; via: string[]; depth?: number };
	where?: { field: string; in: (string | number | boolean)[] }[];
	include_deleted?: boolean;
	relations?: boolean;
};

export type PackageAsset = {
	id: string;
	name: string;
	icon: string | null;
	description: string | null;
	state: string;
	category_id: string;
	revision: number;
	updated_at: string;
	/** the package's values by field name (without the `<package>.` prefix) */
	values: Record<string, unknown>;
};

export type PackageRelation = {
	id: string;
	type: string;
	source: string;
	target: string;
	key: string;
	properties: Record<string, unknown>;
	group_id: string | null;
};

export type PackageGroup = { id: string; source: string; type: string; label: string; min_healthy: number; relation_ids: string[] };

export type PackageData = {
	assets: PackageAsset[];
	relations: PackageRelation[];
	groups: PackageGroup[];
	/** `path` holds the ids of the category's ancestors and of itself */
	categories: Record<string, { id: string; name: string; path: string[] }>;
	/** categories the package is switched on for; their subcategories follow */
	switched_on: { id: string; name: string; path: string[]; names: string[] }[];
};

export class AtlasClient {
	readonly #base: string;
	readonly #token: string;
	readonly #signal?: AbortSignal;
	readonly #patient: boolean;

	constructor(options: {
		apiUrl: string;
		token: string;
		organizationId: string;
		signal?: AbortSignal;
		/** wait and try again when Atlas answers that the rate limit is reached (background jobs) */
		patient?: boolean;
	}) {
		this.#base = `${options.apiUrl.replace(/\/$/, '')}/organizations/${encodeURIComponent(options.organizationId)}/`;
		this.#token = options.token;
		this.#signal = options.signal;
		this.#patient = options.patient ?? false;
	}

	async request<T = unknown>(method: string, path: string, options: { query?: Query; body?: unknown } = {}): Promise<T> {
		const url = new URL(path.replace(/^\/+/, ''), this.#base);
		for (const [name, value] of Object.entries(options.query ?? {}))
			if (value !== undefined && value !== null) url.searchParams.set(name, String(value));
		const send = () =>
			fetch(url, {
				method,
				headers: {
					authorization: `Bearer ${this.#token}`,
					accept: 'application/json',
					...(options.body !== undefined ? { 'content-type': 'application/json' } : {})
				},
				body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
				signal: this.#signal
			});
		let response = await send();
		for (let attempt = 0; this.#patient && response.status === 429 && attempt < 30; attempt++) {
			await response.body?.cancel();
			// a limit refuses the request before anything happens, so sending it again is safe
			const seconds = Number(response.headers.get('retry-after') ?? 5);
			await sleep((Number.isFinite(seconds) ? Math.min(Math.max(seconds, 0), 60) : 5) * 1000, this.#signal);
			response = await send();
		}
		if (response.status === 204) return undefined as T;
		const text = await response.text();
		const json = text ? JSON.parse(text) : undefined;
		if (!response.ok)
			throw new AtlasApiError(response.status, json?.code ?? 'error', json?.detail ?? json?.title ?? response.statusText);
		return json as T;
	}

	get<T = unknown>(path: string, query?: Query) {
		return this.request<T>('GET', path, { query });
	}
	post<T = unknown>(path: string, body?: unknown) {
		return this.request<T>('POST', path, { body });
	}
	put<T = unknown>(path: string, body?: unknown) {
		return this.request<T>('PUT', path, { body });
	}
	patch<T = unknown>(path: string, body?: unknown) {
		return this.request<T>('PATCH', path, { body });
	}
	delete<T = unknown>(path: string) {
		return this.request<T>('DELETE', path);
	}

	/** Saved views (scope `asset:read`). Without a user, only those shared with the organisation. */
	get views() {
		return {
			list: async () => (await this.get<{ data: SavedView[] }>('views')).data,
			/** The assets a view shows now, one page at a time. */
			assets: <T = Record<string, unknown>>(
				id: string,
				paging: { limit?: number; cursor?: string } = {}
			) =>
				this.get<{ data: T[]; next_cursor: string | null }>(
					`views/${encodeURIComponent(id)}/assets`,
					paging
				)
		};
	}

	get assets() {
		return {
			/** Assets that match a filter (scope `asset:read`; relation filters also `relation:read`). */
			query: <T = Record<string, unknown>>(query: AssetQuery) =>
				this.post<{ data: T[]; next_cursor: string | null; total?: number }>('assets/query', query),
			/** Match observations to assets in one change set (scope `assets:reconcile`). */
			reconcile: (items: ReconcileItem[], source?: { agent_job_id: string }) =>
				this.post<ReconcileResult>('assets/reconcile', { items, source })
		};
	}

	/**
	 * Jobs on the organisation's Atlas agents (manifest scopes `agent:<action>`). Each agent runs
	 * them inside its own network under its own policy; Atlas refuses a job up front (409) when
	 * no online agent with the tags supports the action and allows its targets.
	 */
	get agents() {
		const base = 'agent/jobs';
		const create = (action: string, params: unknown, input: AgentJobInput & { waitSeconds?: number } = {}) =>
			this.post<AgentJob>(base, {
				action,
				params,
				tags: input.tags,
				credential: input.credential,
				timeout_seconds: input.timeoutSeconds,
				wait_seconds: input.waitSeconds,
				...(input.ephemeral ? { ephemeral: true } : {})
			});
		const job = (id: string) => this.get<AgentJob>(`${base}/${encodeURIComponent(id)}`);
		const results = async <T = unknown>(id: string): Promise<T[]> => {
			const all: T[] = [];
			let cursor: string | null = '0';
			while (cursor !== null) {
				const page: { data: T[]; next_cursor: string | null } = await this.get(
					`${base}/${encodeURIComponent(id)}/results`,
					{ cursor }
				);
				all.push(...page.data);
				cursor = page.next_cursor;
			}
			return all;
		};
		return {
			/** Queue a job and return it at once (or after up to `waitSeconds` ≤ 30). */
			create,
			job,
			/** All results of a finished job, in the order the agent sent them. */
			results,
			cancel: (id: string) => this.post<AgentJob>(`${base}/${encodeURIComponent(id)}/cancel`),
			/**
			 * Run a job and wait for it: resolves with the finished job and its results, or throws
			 * `AtlasApiError` (`agent_job_failed`) when it failed, expired or was cancelled.
			 */
			run: async <T = unknown>(
				action: string,
				params: unknown,
				input: AgentJobInput & { pollMs?: number; maxWaitMs?: number } = {}
			): Promise<{ job: AgentJob; results: T[] }> => {
				const deadline = Date.now() + (input.maxWaitMs ?? ((input.timeoutSeconds ?? 300) + 60) * 1000);
				let current = await create(action, params, { ...input, waitSeconds: 25 });
				while (!FINISHED.includes(current.status)) {
					if (Date.now() > deadline) {
						await this.post(`${base}/${encodeURIComponent(current.id)}/cancel`).catch(() => undefined);
						throw new AtlasApiError(504, 'agent_job_timeout', `${action} did not finish in time`);
					}
					await sleep(input.pollMs ?? 1000, this.#signal);
					current = await job(current.id);
				}
				if (current.status !== 'succeeded')
					throw new AtlasApiError(502, 'agent_job_failed', current.error ?? `${action} ${current.status}`);
				return { job: current, results: await results<T>(current.id) };
			}
		};
	}

	/**
	 * One change set of many operations (scope `asset:write`; relation operations also
	 * `relation:write`): everything commits or nothing does, and the asset history shows one change.
	 * Created assets get a `ref` that later operations name as `ref:<ref>`.
	 */
	changes(request: ChangeRequest): Promise<ChangeResult> {
		return this.post<ChangeResult>('changes', request);
	}

	/**
	 * Assets with the values of a package's fields, its relations and groups, in one read
	 * (scope `asset:read`). See `PackageQuery` for which assets.
	 */
	packageData(packageKey: string, query: PackageQuery = {}): Promise<PackageData> {
		return this.post<PackageData>(`packages/${encodeURIComponent(packageKey)}/query`, query);
	}

	/**
	 * Store a file of this extension (an image, a PDF); answers the URL members of the
	 * organisation open it with. `owner`: an asset id or `organization`.
	 */
	async storeFile(
		packageKey: string,
		file: Blob,
		options: { name: string; owner: string }
	): Promise<{ url: string; object_name: string; type: string; size: number }> {
		const form = new FormData();
		form.set('file', file, options.name);
		form.set('owner', options.owner);
		const response = await fetch(new URL(`packages/${encodeURIComponent(packageKey)}/files`, this.#base), {
			method: 'POST',
			headers: { authorization: `Bearer ${this.#token}`, accept: 'application/json' },
			body: form,
			signal: this.#signal
		});
		const json = await response.json().catch(() => undefined);
		if (!response.ok)
			throw new AtlasApiError(response.status, json?.code ?? 'error', json?.detail ?? json?.title ?? response.statusText);
		return json;
	}

	/** A function another extension shares; use `ctx.extensions.call`. */
	async callExtension<T = unknown>(extension: string, fn: string, input?: unknown): Promise<T> {
		const path = `extension/calls/${encodeURIComponent(extension)}/${encodeURIComponent(fn)}`;
		return (await this.post<{ result: T }>(path, { input: input ?? null })).result;
	}

	/** Members of the organisation (scope `member:read`). */
	async members(): Promise<Member[]> {
		return (await this.get<{ data: Member[] }>('members')).data;
	}

	/**
	 * Data quality findings of this extension, for background jobs (scope `finding:write`).
	 * `replace` takes everything that is wrong now: what it no longer names is removed, and what
	 * stays keeps its age and dismissal. At most 5000.
	 */
	get findings() {
		return {
			replace: (findings: Finding[]) =>
				this.put<{ created: number; removed: number; kept: number }>('extension/findings', { findings })
		};
	}

	/**
	 * Notify members, from a background job (scope `notice:send`). Each `key` reaches a member
	 * once, so a daily job can send the same notice again. Answers how many got it now.
	 */
	async notify(notice: Notice): Promise<number> {
		return (await this.post<{ delivered: number }>('extension/notices', notice)).delivered;
	}

	/** The extension's own record store (collections declared in `storage.collections`). */
	records<T = Record<string, unknown>>(collection: string) {
		const base = `extension/records/${encodeURIComponent(collection)}`;
		return {
			list: (query: { key?: string; where?: Record<string, string>; limit?: number; cursor?: string } = {}) =>
				this.get<{ data: ExtensionRecord<T>[]; next_cursor: string | null }>(base, {
					key: query.key,
					limit: query.limit,
					cursor: query.cursor,
					...Object.fromEntries(Object.entries(query.where ?? {}).map(([k, v]) => [`where.${k}`, v]))
				}),
			get: (id: string) => this.get<ExtensionRecord<T>>(`${base}/${encodeURIComponent(id)}`),
			create: (data: T, key?: string) => this.post<ExtensionRecord<T>>(base, { data, key }),
			replace: (id: string, data: T) => this.put<ExtensionRecord<T>>(`${base}/${encodeURIComponent(id)}`, { data }),
			put: (key: string, data: T) =>
				this.put<ExtensionRecord<T>>(`${base}/keys/${encodeURIComponent(key)}`, { data }),
			/**
			 * Create or replace many records by key: one request per 500, each in one transaction,
			 * so a large write stays within the API's rate limit.
			 */
			putMany: async (records: { key: string; data: T }[]) => {
				const total = { created: 0, updated: 0 };
				for (let start = 0; start < records.length; start += RECORD_BATCH) {
					const done = await this.put<{ created: number; updated: number }>(`${base}/keys`, {
						records: records.slice(start, start + RECORD_BATCH)
					});
					total.created += done.created;
					total.updated += done.updated;
				}
				return total;
			},
			delete: (id: string) => this.delete<void>(`${base}/${encodeURIComponent(id)}`)
		};
	}
}
