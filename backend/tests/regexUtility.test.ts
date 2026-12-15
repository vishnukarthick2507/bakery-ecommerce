import { describe, expect, it } from "vitest";

import {
  MAX_SEARCH_TERM_LENGTH,
  SEARCH_TERM_TOO_LONG_MESSAGE,
  escapeRegexLiteral,
  searchTermSchema,
  toSearchPattern,
} from "../src/lib/regex.js";

describe("escapeRegexLiteral", () => {
  it("escapes every regex metacharacter individually", () => {
    expect(escapeRegexLiteral(".")).toBe("\\.");
    expect(escapeRegexLiteral("*")).toBe("\\*");
    expect(escapeRegexLiteral("+")).toBe("\\+");
    expect(escapeRegexLiteral("?")).toBe("\\?");
    expect(escapeRegexLiteral("^")).toBe("\\^");
    expect(escapeRegexLiteral("$")).toBe("\\$");
    expect(escapeRegexLiteral("{")).toBe("\\{");
    expect(escapeRegexLiteral("}")).toBe("\\}");
    expect(escapeRegexLiteral("(")).toBe("\\(");
    expect(escapeRegexLiteral(")")).toBe("\\)");
    expect(escapeRegexLiteral("|")).toBe("\\|");
    expect(escapeRegexLiteral("[")).toBe("\\[");
    expect(escapeRegexLiteral("]")).toBe("\\]");
    expect(escapeRegexLiteral("\\")).toBe("\\\\");
  });

  it("escapes a mixed pattern so it becomes a literal", () => {
    expect(escapeRegexLiteral("(a+)+$")).toBe("\\(a\\+\\)\\+\\$");
    expect(escapeRegexLiteral(".*")).toBe("\\.\\*");
    expect(escapeRegexLiteral("a[b]{2}|c")).toBe("a\\[b\\]\\{2\\}\\|c");
  });

  it("leaves plain text, digits, spaces and unicode untouched", () => {
    expect(escapeRegexLiteral("Choco Special 2")).toBe("Choco Special 2");
    expect(escapeRegexLiteral("9840912345")).toBe("9840912345");
    expect(escapeRegexLiteral("Café")).toBe("Café");
  });

  it("escapes an existing backslash before the next character", () => {
    expect(escapeRegexLiteral("a\\b")).toBe("a\\\\b");
  });
});

describe("toSearchPattern", () => {
  it("returns null for missing, empty and whitespace-only input", () => {
    expect(toSearchPattern(undefined)).toBeNull();
    expect(toSearchPattern(null)).toBeNull();
    expect(toSearchPattern("")).toBeNull();
    expect(toSearchPattern("   ")).toBeNull();
    expect(toSearchPattern("\t\n")).toBeNull();
  });

  it("trims the term before escaping", () => {
    expect(toSearchPattern("  Choco  ")).toBe("Choco");
    expect(toSearchPattern("  (Special  ")).toBe("\\(Special");
  });

  it("escapes metacharacters in the returned pattern", () => {
    expect(toSearchPattern(".*")).toBe("\\.\\*");
    expect(toSearchPattern("(a+)+$")).toBe("\\(a\\+\\)\\+\\$");
  });

  it("keeps a plain term unchanged", () => {
    expect(toSearchPattern("order SV-123")).toBe("order SV-123");
  });

  it("does not truncate a long term (length is enforced by validation)", () => {
    const longTerm = "a".repeat(MAX_SEARCH_TERM_LENGTH + 1);
    expect(toSearchPattern(longTerm)).toHaveLength(MAX_SEARCH_TERM_LENGTH + 1);
  });
});

describe("searchTermSchema", () => {
  it("accepts a plain term and trims it", () => {
    const parsed = searchTermSchema.safeParse("  Choco  ");
    expect(parsed.success).toBe(true);
    if (parsed.success) expect(parsed.data).toBe("Choco");
  });

  it("accepts exactly the maximum length", () => {
    const parsed = searchTermSchema.safeParse("a".repeat(MAX_SEARCH_TERM_LENGTH));
    expect(parsed.success).toBe(true);
  });

  it("rejects one character over the maximum with the shared message", () => {
    const parsed = searchTermSchema.safeParse("a".repeat(MAX_SEARCH_TERM_LENGTH + 1));
    expect(parsed.success).toBe(false);
    if (!parsed.success) {
      expect(parsed.error.issues[0]?.message).toBe(SEARCH_TERM_TOO_LONG_MESSAGE);
    }
  });

  it("counts the trimmed value against the limit, not the padding", () => {
    const padded = `${" ".repeat(20)}${"a".repeat(MAX_SEARCH_TERM_LENGTH)}${" ".repeat(20)}`;
    const parsed = searchTermSchema.safeParse(padded);
    expect(parsed.success).toBe(true);
    if (parsed.success) expect(parsed.data).toHaveLength(MAX_SEARCH_TERM_LENGTH);
  });

  it("rejects an empty term after trimming is not a schema error (caller decides)", () => {
    // The schema allows an empty string; controllers treat it as "no filter".
    expect(searchTermSchema.safeParse("   ").success).toBe(true);
  });

  it("rejects non-string values", () => {
    expect(searchTermSchema.safeParse(["a", "b"]).success).toBe(false);
    expect(searchTermSchema.safeParse({ $ne: "x" }).success).toBe(false);
  });
});
