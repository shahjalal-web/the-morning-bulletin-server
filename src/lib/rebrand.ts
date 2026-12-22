/**
 * The publication's former names and what they become. Bangla suffixes
 * ("-এর", "-এ") follow the name, so replacing the stem covers them too.
 */
export const BRAND_RENAMES: [from: string, to: string][] = [
  ["The Morning Bulletin", "The Times Perspective"],
  ["the Morning Bulletin", "the Times Perspective"],
  ["THE MORNING BULLETIN", "THE TIMES PERSPECTIVE"],
  ["Morning Bulletin", "Times Perspective"],
  ["দ্য মর্নিং বুলেটিন", "দ্য টাইমস পারস্পেক্টিভ"],
  ["মর্নিং বুলেটিন", "টাইমস পারস্পেক্টিভ"],
];

function renameText(s: string): string {
  let out = s;
  for (const [from, to] of BRAND_RENAMES) out = out.split(from).join(to);
  return out;
}

/**
 * Returns a copy of a stored value with every old name replaced, or `undefined`
 * when nothing in it changed. Walks nested objects and arrays; ids, dates and
 * other non-text values are left alone.
 */
export function renameInValue(value: unknown): unknown {
  if (typeof value === "string") {
    const next = renameText(value);
    return next === value ? undefined : next;
  }
  if (Array.isArray(value)) {
    let changed = false;
    const next = value.map((v) => {
      const r = renameInValue(v);
      if (r === undefined) return v;
      changed = true;
      return r;
    });
    return changed ? next : undefined;
  }
  if (value && typeof value === "object" && Object.getPrototypeOf(value) === Object.prototype) {
    let changed = false;
    const next: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) {
      const r = renameInValue(v);
      next[k] = r === undefined ? v : r;
      if (r !== undefined) changed = true;
    }
    return changed ? next : undefined;
  }
  return undefined;
}
