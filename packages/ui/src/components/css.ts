/**
 * `style` attribute helper: the caller's own `style` first, then the given declarations (empty
 * ones skipped), so the component's props win where both set the same property. Used instead of
 * `style:` directives, which would drop a property from the caller's `style` even when the
 * directive's value is empty.
 */
export function styleWith(
	base: string | null | undefined,
	declarations: Record<string, string | number | null | undefined | false>
): string | undefined {
	let out = (base ?? '').trim();
	if (out && !out.endsWith(';')) out += ';';
	for (const [property, value] of Object.entries(declarations)) {
		if (value === null || value === undefined || value === false || value === '') continue;
		out += `${out && !out.endsWith(' ') ? ' ' : ''}${property}: ${value};`;
	}
	return out || undefined;
}

/** Class names joined with spaces, falsy ones skipped. */
export function classes(...names: (string | null | undefined | false)[]): string {
	return names.filter(Boolean).join(' ');
}
