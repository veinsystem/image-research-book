export const INVITE_ID_BYTES = 32;
export const INVITE_NAME_MAX_LENGTH = 40;

type FillRandomValues = (bytes: Uint8Array) => Uint8Array;

export function createInviteSecret(fillRandomValues: FillRandomValues = (bytes) => crypto.getRandomValues(bytes)) {
  const bytes = fillRandomValues(new Uint8Array(INVITE_ID_BYTES));
  if (bytes.byteLength !== INVITE_ID_BYTES) throw new Error("invite randomness unavailable");
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export function normalizeInviteName(value: unknown) {
  if (typeof value !== "string") return "";
  return value
    .normalize("NFKC")
    .replace(/[\u0000-\u001F\u007F]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, INVITE_NAME_MAX_LENGTH);
}

export function inviteOwnerLabel(displayName: string) {
  const name = normalizeInviteName(displayName);
  if (!name) return "あなた";
  return /(?:さん|様|さま)$/.test(name) ? name : `${name}さん`;
}

export async function hashInviteToken(token: string) {
  const bytes = new TextEncoder().encode(token);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export function isInviteToken(value: string | null | undefined): value is string {
  return typeof value === "string" && /^[a-f0-9]{64}$/.test(value);
}

export function buildInviteUrl(origin: string, inviteToken: string) {
  const url = new URL("/", origin);
  url.searchParams.set("invite", inviteToken);
  return url.toString();
}

export function buildInviteShortcutEndpoint(origin: string, inviteToken: string) {
  const url = new URL("/api/images", origin);
  url.searchParams.set("invite", inviteToken);
  return url.toString();
}
