/**
 * Escapes special regular-expression metacharacters in user-supplied search strings
 * before building MongoDB `$regex` queries.
 */
export function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
