import assert from "node:assert/strict";
import test from "node:test";
import { removeCredentialQuery } from "../lib/url-security.ts";

test("removes invite, access, and device after session exchange", () => {
  const input = `https://example.invalid/?invite=${"ab".repeat(32)}&access=owner-value&device=legacy&setup=1#guide`;
  assert.equal(removeCredentialQuery(input), "/?setup=1#guide");
});

test("does not alter unrelated query parameters", () => {
  assert.equal(removeCredentialQuery("https://example.invalid/board?theme=material"), "/board?theme=material");
});
