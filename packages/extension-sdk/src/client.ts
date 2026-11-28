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

export class AtlasClient {
	readonly #base: string;
	readonly #token: string;
	readonly #signal?: AbortSignal;

	constructor(options: { apiUrl: string; token: string; organizationId: string; signal?: AbortSignal }) {
		this.#base = `${options.apiUrl.replace(/\/$/, '')}/organizations/${encodeURIComponent(options.organizationId)}/`;
		this.#token = options.token;
		this.#signal = options.signal;
	}

	async request<T = unknown>(method: string, path: string, options: { query?: Query; body?: unknown } = {}): Promise<T> {
		const url = new URL(path.replace(/^\/+/, ''), this.#base);
		for (const [name, value] of Object.entries(options.query ?? {}))
			if (value !== undefined && value !== null) url.searchParams.set(name, String(value));
		const response = await fetch(url, {
			method,
			headers: {
				authorization: `Bearer ${this.#token}`,
				accept: 'application/json',
				...(options.body !== undefined ? { 'content-type': 'application/json' } : {})
			},
			body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
			signal: this.#signal
		});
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
			delete: (id: string) => this.delete<void>(`${base}/${encodeURIComponent(id)}`)
		};
	}
}
