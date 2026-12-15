import { z } from "zod";

/*
|--------------------------------------------------------------------------
| SAFE SEARCH TERM HELPERS
|--------------------------------------------------------------------------
| Every user-supplied search term is treated as a literal string. Regex
| metacharacters never act as a pattern, so a caller cannot inject a wildcard
| or a costly backtracking expression into a MongoDB `$regex` query.
|
| Rules:
| - Input is trimmed. Empty or whitespace-only input means "no filter".
| - Terms longer than MAX_SEARCH_TERM_LENGTH are rejected by validation with
|   HTTP 400. They are never silently truncated.
| - Matching stays substring-based and case-insensitive. The caller keeps
|   `$options: "i"`.
|
| Usage:
|   const pattern = toSearchPattern(search);
|   if (pattern) {
|     filter.$or = [{ name: { $regex: pattern, $options: "i" } }];
|   }
|--------------------------------------------------------------------------
*/

/** Maximum accepted search term length, in characters, after trimming. */
export const MAX_SEARCH_TERM_LENGTH = 100;

/** Message used by query validation when a search term is too long. */
export const SEARCH_TERM_TOO_LONG_MESSAGE = `Search term must be ${MAX_SEARCH_TERM_LENGTH} characters or fewer.`;

/**
 * Shared query-field schema for search terms.
 * Trims first, then enforces the length limit, so a term with padding cannot
 * pass and a term of exactly MAX_SEARCH_TERM_LENGTH characters is accepted.
 */
export const searchTermSchema = z
  .string()
  .trim()
  .max(MAX_SEARCH_TERM_LENGTH, SEARCH_TERM_TOO_LONG_MESSAGE);

/**
 * Escapes every regular-expression metacharacter in a value so it is matched
 * literally by a MongoDB `$regex` query.
 */
export function escapeRegexLiteral(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Converts a raw search term into a safe literal regex pattern.
 * Returns null when there is nothing to search for, so the caller adds no
 * filter and keeps the existing list behaviour.
 */
export function toSearchPattern(raw: string | null | undefined): string | null {
  const term = (raw ?? "").trim();
  if (!term) return null;
  return escapeRegexLiteral(term);
}
