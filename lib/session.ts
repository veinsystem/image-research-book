import { createInviteSecret, hashInviteToken } from "./invite.ts";

export const INVITE_SESSION_COOKIE = "irb_session";
export const INVITE_SESSION_TTL_SECONDS = 12 * 60 * 60;

export function createSessionSecret() {
  return createInviteSecret();
}

export function hashSessionSecret(secret: string) {
  return hashInviteToken(secret);
}

export function readCookie(request: Request, name: string) {
  const cookie = request.headers.get("cookie") ?? "";
  for (const part of cookie.split(";")) {
    const [key, ...value] = part.trim().split("=");
    if (key === name) return decodeURIComponent(value.join("="));
  }
  return "";
}

export function inviteSessionCookie(secret: string, secure: boolean) {
  const attributes = [
    `${INVITE_SESSION_COOKIE}=${encodeURIComponent(secret)}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Strict",
    `Max-Age=${INVITE_SESSION_TTL_SECONDS}`,
  ];
  if (secure) attributes.push("Secure");
  return attributes.join("; ");
}

export function expiredInviteSessionCookie(secure: boolean) {
  return inviteSessionCookie("", secure).replace(`Max-Age=${INVITE_SESSION_TTL_SECONDS}`, "Max-Age=0");
}
