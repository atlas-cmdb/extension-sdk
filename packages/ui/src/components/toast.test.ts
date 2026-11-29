import { describe, expect, it } from 'vitest';
import { createToaster, type Clock, type Toast } from './toast.js';

function fakeClock() {
	let now = 1000;
	const timers = new Map<number, { at: number; run: () => void }>();
	let next = 1;
	const clock: Clock = {
		now: () => now,
		setTimeout: (run, ms) => {
			const id = next++;
			timers.set(id, { at: now + ms, run });
			return id;
		},
		clearTimeout: (id) => void timers.delete(id as number)
	};
	const advance = (ms: number) => {
		now += ms;
		for (const [id, timer] of [...timers]) {
			if (timer.at <= now) {
				timers.delete(id);
				timer.run();
			}
		}
	};
	return { clock, advance, pending: () => timers.size };
}

describe('toasts', () => {
	it('queues a toast with defaults and the variant icon', () => {
		const { clock } = fakeClock();
		const toasts = createToaster(clock);
		toasts.push({ title: 'Saved', message: 'Rack A', variant: 'success' });
		const [toast] = toasts.list();
		expect(toast).toMatchObject({ title: 'Saved', message: 'Rack A', created_at: 1000, expires_at: 5000 });
		expect(toast!.options).toMatchObject({ duration: 4000, dismissable: true, progress: true, icon: 'check-circle-fill' });
	});

	it('removes a toast after its duration', () => {
		const { clock, advance } = fakeClock();
		const toasts = createToaster(clock);
		toasts.push({ message: 'a', duration: 2000 });
		toasts.push({ message: 'b' });
		advance(2000);
		expect(toasts.list().map((t) => t.message)).toEqual(['b']);
		advance(2000);
		expect(toasts.list()).toEqual([]);
	});

	it('keeps a toast with duration -1 until dismissed', () => {
		const { clock, advance, pending } = fakeClock();
		const toasts = createToaster(clock);
		const handle = toasts.push({ message: 'sticky', duration: -1, progress: true, dismissable: false });
		expect(pending()).toBe(0);
		advance(60_000);
		const [toast] = toasts.list();
		expect(toast!.expires_at).toBeNull();
		expect(toast!.options).toMatchObject({ dismissable: true, progress: false });
		handle.dismiss();
		expect(toasts.list()).toEqual([]);
	});

	it('notifies subscribers like a Svelte store', () => {
		const { clock } = fakeClock();
		const toasts = createToaster(clock);
		const seen: number[] = [];
		const unsubscribe = toasts.subscribe((list: Toast[]) => seen.push(list.length));
		const { id } = toasts.push({ message: 'x' });
		toasts.delete(id);
		toasts.delete(id); // no change, no notification
		unsubscribe();
		toasts.push({ message: 'y' });
		expect(seen).toEqual([0, 1, 0]);
	});

	it('clear stops the timers', () => {
		const { clock, pending } = fakeClock();
		const toasts = createToaster(clock);
		toasts.push({ message: 'a' });
		toasts.push({ message: 'b', icon: 'bell' });
		expect(toasts.list()[1]!.options.icon).toBe('bell');
		toasts.clear();
		expect(toasts.list()).toEqual([]);
		expect(pending()).toBe(0);
	});
});
