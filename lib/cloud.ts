import { env } from "cloudflare:workers";
import { resolveDeviceId } from "./device-id";
import { resolveRequestScope, type RequestScope } from "./request-scope";
import { INVITE_SESSION_COOKIE, readCookie } from "./session";

export type ResearchBookEnv = {
  DB: D1Database;
  BUCKET: R2Bucket;
  VIEW_TOKEN?: string;
  CAPTURE_TOKEN?: string;
  SHORTCUT_URL?: string;
};

export const cloudEnv = env as unknown as ResearchBookEnv;

function safeEqual(left: string, right: string) {
  if (!left || !right || left.length !== right.length) return false;
  let mismatch = 0;
  for (let index = 0; index < left.length; index += 1) {
    mismatch |= left.charCodeAt(index) ^ right.charCodeAt(index);
  }
  return mismatch === 0;
}

function bearerToken(request: Request) {
  const authorization = request.headers.get("authorization") ?? "";
  return authorization.startsWith("Bearer ") ? authorization.slice(7).trim() : "";
}

export function suppliedToken(request: Request) {
  return new URL(request.url).searchParams.get("access")?.trim() || bearerToken(request) || "";
}

export function suppliedDeviceId(request: Request) {
  return resolveDeviceId(
    new URL(request.url).searchParams.get("device"),
    request.headers.get("x-device-id"),
  );
}

export function suppliedInviteToken(request: Request) {
  return new URL(request.url).searchParams.get("invite")?.trim() ?? null;
}

export function canOwnerView(request: Request) {
  const hostname = new URL(request.url).hostname;
  const expected = cloudEnv.VIEW_TOKEN || (["localhost", "127.0.0.1", "::1"].includes(hostname) ? "dev-view" : "");
  return safeEqual(suppliedToken(request), expected);
}

export function canOwnerCapture(request: Request) {
  const supplied = suppliedToken(request);
  const hostname = new URL(request.url).hostname;
  const local = ["localhost", "127.0.0.1", "::1"].includes(hostname);
  const capture = cloudEnv.CAPTURE_TOKEN || (local ? "dev-capture" : "");
  const view = cloudEnv.VIEW_TOKEN || (local ? "dev-view" : "");
  return safeEqual(supplied, capture) || safeEqual(supplied, view);
}

async function findInviteByTokenHash(tokenHash: string) {
  const now = Date.now();
  const invitation = await cloudEnv.DB.prepare(
    `SELECT device_id AS libraryId, display_name AS displayName
       FROM invitations
      WHERE token_hash = ? AND revoked_at IS NULL AND expires_at > ?
      LIMIT 1`,
  ).bind(tokenHash, now).first<{ libraryId: string; displayName: string }>();
  if (invitation) {
    await cloudEnv.DB.prepare(
      "UPDATE invitations SET first_used_at = COALESCE(first_used_at, ?), last_used_at = ? WHERE token_hash = ?",
    ).bind(now, now, tokenHash).run();
  }
  return invitation;
}

async function findSessionByHash(sessionHash: string) {
  const now = Date.now();
  const session = await cloudEnv.DB.prepare(
    `SELECT sessions.device_id AS libraryId, invitations.display_name AS displayName
       FROM invite_sessions AS sessions
       JOIN invitations ON invitations.token_hash = sessions.token_hash
      WHERE sessions.session_hash = ?
        AND sessions.expires_at > ?
        AND invitations.expires_at > ?
        AND invitations.revoked_at IS NULL
      LIMIT 1`,
  ).bind(sessionHash, now, now).first<{ libraryId: string; displayName: string }>();
  if (session) {
    await cloudEnv.DB.prepare("UPDATE invite_sessions SET last_used_at = ? WHERE session_hash = ?")
      .bind(now, sessionHash).run();
  }
  return session;
}

export async function resolveViewScope(request: Request): Promise<RequestScope | null> {
  return resolveRequestScope({
    requestUrl: request.url,
    ownerAuthorized: canOwnerView(request),
    ownerLibraryId: suppliedDeviceId(request),
    sessionSecret: readCookie(request, INVITE_SESSION_COOKIE),
    findInviteByTokenHash,
    findSessionByHash,
  });
}

export async function resolveCaptureScope(request: Request): Promise<RequestScope | null> {
  return resolveRequestScope({
    requestUrl: request.url,
    ownerAuthorized: canOwnerCapture(request),
    ownerLibraryId: suppliedDeviceId(request),
    sessionSecret: readCookie(request, INVITE_SESSION_COOKIE),
    findInviteByTokenHash,
    findSessionByHash,
  });
}

export function privateJson(data: unknown, init: ResponseInit = {}) {
  const headers = new Headers(init.headers);
  headers.set("cache-control", "no-store");
  headers.set("referrer-policy", "no-referrer");
  headers.set("x-content-type-options", "nosniff");
  return Response.json(data, { ...init, headers });
}

export function unauthorized() {
  return privateJson({ error: "private" }, { status: 401 });
}

export function forbidden() {
  return privateJson({ error: "not allowed" }, { status: 403 });
}

export function notFound() {
  return privateJson({ error: "not found" }, { status: 404 });
}
