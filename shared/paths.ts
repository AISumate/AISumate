/** Path segment safe to use in a file path and an href. */
export function safeSegment(s: string): string {
  return String(s ?? "").replace(/[^A-Za-z0-9_-]/g, "");
}

/** Internal listing URL, or "" when a segment would be empty. */
export function toolHref(tableKey: string, id: string): string {
  const table = safeSegment(tableKey);
  const rec = safeSegment(id);
  if (!table || !rec) return "";
  return `/tool/${table}/${rec}`;
}
