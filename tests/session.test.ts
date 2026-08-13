import assert from "node:assert/strict";
import test from "node:test";
import {
  expiredInviteSessionCookie,
  inviteSessionCookie,
  INVITE_SESSION_COOKIE,
  readCookie,
} from "../lib/session.ts";

test("sets a short-lived HttpOnly, Secure, SameSite session cookie", () => {
  const cookie = inviteSessionCookie("ab".repeat(32), true);
  assert.match(cookie, new RegExp(`^${INVITE_SESSION_COOKIE}=`));
  assert.match(cookie, /HttpOnly/);
  assert.match(cookie, /Secure/);
  assert.match(cookie, /SameSite=Strict/);
  assert.match(cookie, /Max-Age=43200/);
});

test("local development can omit Secure while retaining browser isolation", () => {
  const cookie = inviteSessionCookie("ab".repeat(32), false);
  assert.doesNotMatch(cookie, /Secure/);
  assert.match(cookie, /HttpOnly/);
  assert.match(cookie, /SameSite=Strict/);
});

test("reads only the named cookie and supports explicit expiry", () => {
  const request = new Request("https://example.invalid", { headers: { cookie: `other=x; ${INVITE_SESSION_COOKIE}=session-value` } });
  assert.equal(readCookie(request, INVITE_SESSION_COOKIE), "session-value");
  assert.match(expiredInviteSessionCookie(true), /Max-Age=0/);
});
