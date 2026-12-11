import { describe, expect, it } from "vitest";
import { safeRedirectTarget } from "../../lib/safe-redirect.mjs";

describe("safeRedirectTarget", () => {
  it.each([
    ["/checkout?step=delivery#address", "/checkout?step=delivery#address"],
    ["/\\\\evil.example", null],
    ["//evil.example/path", null],
    ["https://evil.example/path", null],
    ["javascript:alert(1)", null],
    [null, null],
  ])("maps %j to a safe local path", (input, expected) => {
    expect(safeRedirectTarget(input)).toBe(expected);
  });
});
