import assert from "node:assert/strict";
import test from "node:test";
import {
  buildInviteShortcutEndpoint,
  buildInviteUrl,
  createInviteSecret,
  hashInviteToken,
  inviteOwnerLabel,
  isInviteToken,
  normalizeInviteName,
} from "../lib/invite.ts";
import { resolveRequestScope } from "../lib/request-scope.ts";

const inviteToken = "ab".repeat(32);
const inviteDevice = "cd".repeat(32);

test("creates a 256-bit URL-safe invite secret", () => {
  const secret = createInviteSecret((bytes) => {
    bytes.forEach((_, index) => { bytes[index] = index; });
    return bytes;
  });
  assert.equal(secret.length, 64);
  assert.match(secret, /^[a-f0-9]{64}$/);
  assert.equal(isInviteToken(secret), true);
  assert.equal(isInviteToken("a".repeat(63)), false);
});

test("normalizes optional display names without adding duplicate honorifics", () => {
  assert.equal(normalizeInviteName("  田\n中\u0000  "), "田中");
  assert.equal(normalizeInviteName("x".repeat(50)).length, 40);
  assert.equal(inviteOwnerLabel("田中"), "田中さん");
  assert.equal(inviteOwnerLabel("田中さん"), "田中さん");
  assert.equal(inviteOwnerLabel(""), "あなた");
});

test("invite and shortcut URLs contain only the invite credential", () => {
  const inviteUrl = new URL(buildInviteUrl("https://example.invalid", inviteToken));
  const shortcutUrl = new URL(buildInviteShortcutEndpoint("https://example.invalid", inviteToken));
  for (const url of [inviteUrl, shortcutUrl]) {
    assert.equal(url.searchParams.get("invite"), inviteToken);
    assert.equal(url.searchParams.has("access"), false);
    assert.equal(url.searchParams.has("device"), false);
  }
  assert.equal(shortcutUrl.pathname, "/api/images");
});

test("invite token always wins and ignores access and device overrides", async () => {
  let receivedHash = "";
  const scope = await resolveRequestScope({
    requestUrl: `https://example.invalid/?invite=${inviteToken}&access=owner-secret&device=legacy`,
    ownerAuthorized: true,
    ownerLibraryId: "legacy",
    findInviteByTokenHash: async (tokenHash) => {
      receivedHash = tokenHash;
      return { libraryId: inviteDevice, displayName: "田中" };
    },
  });
  assert.deepEqual(scope, { libraryId: inviteDevice, inviteName: "田中", mode: "invite" });
  assert.equal(receivedHash, await hashInviteToken(inviteToken));
  assert.notEqual(receivedHash, inviteToken);
});

test("invalid or unknown invite never falls back to owner access", async () => {
  for (const value of ["short", "f".repeat(64)]) {
    const scope = await resolveRequestScope({
      requestUrl: `https://example.invalid/?invite=${value}&access=owner-secret&device=legacy`,
      ownerAuthorized: true,
      ownerLibraryId: "legacy",
      findInviteByTokenHash: async () => null,
    });
    assert.equal(scope, null);
  }
});

test("owner access without invite keeps legacy and explicit device behavior", async () => {
  const scope = await resolveRequestScope({
    requestUrl: "https://example.invalid/?access=owner-secret",
    ownerAuthorized: true,
    ownerLibraryId: "legacy",
    findInviteByTokenHash: async () => { throw new Error("invite lookup must not run"); },
  });
  assert.deepEqual(scope, { libraryId: "legacy", inviteName: "", mode: "owner" });
});

test("owner access takes precedence over a stale invite session", async () => {
  const scope = await resolveRequestScope({
    requestUrl: "https://example.invalid/?access=owner-secret&device=legacy",
    ownerAuthorized: true,
    ownerLibraryId: "legacy",
    sessionSecret: "ef".repeat(32),
    findInviteByTokenHash: async () => null,
    findSessionByHash: async () => { throw new Error("session lookup must not run"); },
  });
  assert.deepEqual(scope, { libraryId: "legacy", inviteName: "", mode: "owner" });
});

test("a valid hashed session resolves only its server-side Library", async () => {
  let receivedHash = "";
  const sessionSecret = "ef".repeat(32);
  const scope = await resolveRequestScope({
    requestUrl: "https://example.invalid/",
    ownerAuthorized: false,
    ownerLibraryId: "legacy",
    sessionSecret,
    findInviteByTokenHash: async () => null,
    findSessionByHash: async (sessionHash) => {
      receivedHash = sessionHash;
      return { libraryId: inviteDevice, displayName: "田中" };
    },
  });
  assert.deepEqual(scope, { libraryId: inviteDevice, inviteName: "田中", mode: "invite" });
  assert.equal(receivedHash, await hashInviteToken(sessionSecret));
  assert.notEqual(receivedHash, sessionSecret);
});
