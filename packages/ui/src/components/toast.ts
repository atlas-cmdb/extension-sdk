/**
 * Toast queue. `toasts.push({ message, title, variant, duration, progress })` adds a toast; a
 * mounted `<Toaster />` shows the queue. The queue is plain TypeScript (no DOM), so it can be
 * used from anywhere in an extension and tested in Node.
 */

export type ToastVariant = 'default' | 'success' | 'info' | 'warning' | 'danger';

export interface ToastAction {
	label: string;
	onclick: () => void;
	primary?: boolean;
}

export interface ToastOptions {
	/** Milliseconds before it goes away; -1 keeps it until dismissed. Default 4000. */
	duration?: number;
	/** Shows a close button. Default true. */
	dismissable?: boolean;
	/** Shows a bar counting down the duration. Default true. */
	progress?: boolean;
	/** Bootstrap Icons name; defaults to one matching the variant. */
	icon?: string;
	variant?: ToastVariant;
	/** Extra inline style for the toast. */
	style?: string;
	/** Buttons below the message; clicking one runs it and dismisses the toast. */
	actions?: ToastAction[];
	/** Clicking the toast (not one of its buttons) runs this and dismisses it. */
	onclick?: () => void;
}

export type ToastInput = { message: string; title?: string | null } & ToastOptions;

export type Toast = {
	id: string;
	title?: string | null;
	message: string;
	created_at: number;
	/** When it goes away by itself; null when it stays until dismissed. */
	expires_at: number | null;
	options: ToastOptions & { duration: number; dismissable: boolean; progress: boolean; variant: ToastVariant };
	remove: () => void;
};

export type ToastHandle = { id: string; dismiss: () => void };

export const toastDefaults = {
	duration: 4000,
	dismissable: true,
	progress: true,
	variant: 'default' as ToastVariant
};

export const variantIcons: Record<ToastVariant, string | undefined> = {
	default: undefined,
	success: 'check-circle-fill',
	info: 'info-circle-fill',
	warning: 'exclamation-triangle-fill',
	danger: 'exclamation-circle-fill'
};

export type Clock = {
	now: () => number;
	setTimeout: (callback: () => void, ms: number) => unknown;
	clearTimeout: (handle: unknown) => void;
};

const systemClock: Clock = {
	now: () => Date.now(),
	setTimeout: (callback, ms) => setTimeout(callback, ms),
	clearTimeout: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>)
};

let counter = 0;
const newId = () =>
	typeof crypto !== 'undefined' && 'randomUUID' in crypto
		? crypto.randomUUID()
		: `toast-${Date.now().toString(36)}-${(counter++).toString(36)}`;

export type Toaster = ReturnType<typeof createToaster>;

/** A toast queue; `toasts` below is the shared one. `clock` is replaceable for tests. */
export function createToaster(clock: Clock = systemClock) {
	let queue: Toast[] = [];
	const timers = new Map<string, unknown>();
	const subscribers = new Set<(value: Toast[]) => void>();

	const publish = () => {
		const snapshot = [...queue];
		for (const subscriber of subscribers) subscriber(snapshot);
	};

	const stopTimer = (id: string) => {
		if (!timers.has(id)) return;
		clock.clearTimeout(timers.get(id));
		timers.delete(id);
	};

	const remove = (id: string) => {
		stopTimer(id);
		const before = queue.length;
		queue = queue.filter((toast) => toast.id !== id);
		if (queue.length !== before) publish();
	};

	return {
		push(input: ToastInput): ToastHandle {
			const id = newId();
			const created_at = clock.now();
			const options = { ...toastDefaults, ...input };
			const { message, title, ...rest } = options;
			const resolved: Toast['options'] = { ...rest };
			if (resolved.duration === -1) {
				resolved.dismissable = true;
				resolved.progress = false;
			}
			resolved.icon ??= variantIcons[resolved.variant];
			const toast: Toast = {
				id,
				title,
				message,
				created_at,
				expires_at: resolved.duration === -1 ? null : created_at + resolved.duration,
				options: resolved,
				remove: () => remove(id)
			};
			queue = [...queue, toast];
			publish();
			if (resolved.duration !== -1) timers.set(id, clock.setTimeout(() => remove(id), resolved.duration));
			return { id, dismiss: () => remove(id) };
		},
		delete: remove,
		list(): Toast[] {
			return [...queue];
		},
		clear() {
			for (const id of timers.keys()) clock.clearTimeout(timers.get(id));
			timers.clear();
			if (queue.length) {
				queue = [];
				publish();
			}
		},
		/** Svelte store contract: `$toasts` is the current queue. */
		subscribe(subscriber: (value: Toast[]) => void): () => void {
			subscriber([...queue]);
			subscribers.add(subscriber);
			return () => {
				subscribers.delete(subscriber);
			};
		}
	};
}

/** The shared toast queue, shown by `<Toaster />`. */
export const toasts = createToaster();
