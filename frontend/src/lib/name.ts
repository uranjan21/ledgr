/**
 * Name helpers.
 *
 * User names in this app commonly carry a professional honorific prefix
 * (e.g. "CA Rajesh Sharma", "CS Priya Mehta", "Adv. Amit Verma"). A naive
 * `name.split(' ')[0]` would surface the title ("CA") instead of the person's
 * actual first name. These helpers strip a leading honorific first.
 */

/** Leading honorifics to skip, normalised (lowercase, no trailing dot). */
const HONORIFICS = new Set([
  'ca', 'cs', 'cma', 'cpa', 'adv', 'advocate',
  'dr', 'mr', 'mrs', 'ms', 'mx', 'prof', 'shri', 'smt', 'sri',
]);

/** Split a display name into [honorific?, ...rest] dropping the honorific. */
function withoutHonorific(name: string): string[] {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length > 1) {
    const lead = parts[0].toLowerCase().replace(/\.$/, '');
    if (HONORIFICS.has(lead)) return parts.slice(1);
  }
  return parts;
}

/**
 * Person's first name, ignoring any leading honorific.
 *   "CA Rajesh Sharma" → "Rajesh"
 *   "Priya Mehta"      → "Priya"
 *   "Adv. Amit"        → "Amit"
 * Returns `fallback` when the name is empty/undefined.
 */
export function firstNameOf(name?: string | null, fallback = ''): string {
  if (!name) return fallback;
  return withoutHonorific(name)[0] ?? fallback;
}
