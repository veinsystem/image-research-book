import { and, eq, gt, isNull } from "drizzle-orm";
import { getDb } from "../../../../db";
import { invitations, inviteSessions } from "../../../../db/schema";
import { cloudEnv, privateJson, unauthorized } from "../../../../lib/cloud";
import { hashInviteToken, isInviteToken } from "../../../../lib/invite";
import { createSessionSecret, hashSessionSecret, inviteSessionCookie, INVITE_SESSION_TTL_SECONDS } from "../../../../lib/session";
import { ensureSchema } from "../../../../lib/schema";

function secureRequest(request: Request) {
  return new URL(request.url).protocol === "https:";
}

export async function POST(request: Request) {
  await ensureSchema();
  let token = "";
  try {
    const payload = await request.json() as { invite?: unknown };
    token = typeof payload.invite === "string" ? payload.invite.trim() : "";
  } catch {
    return unauthorized();
  }
  if (!isInviteToken(token)) return unauthorized();
  const tokenHash = await hashInviteToken(token);
  const now = new Date();
  const [invitation] = await getDb().select({
    tokenHash: invitations.tokenHash,
    deviceId: invitations.deviceId,
  }).from(invitations).where(and(
    eq(invitations.tokenHash, tokenHash),
    isNull(invitations.revokedAt),
    gt(invitations.expiresAt, now),
  )).limit(1);
  if (!invitation) return unauthorized();

  const secret = createSessionSecret();
  const sessionHash = await hashSessionSecret(secret);
  const expiresAt = new Date(now.getTime() + INVITE_SESSION_TTL_SECONDS * 1000);
  await getDb().insert(inviteSessions).values({
    sessionHash,
    tokenHash,
    deviceId: invitation.deviceId,
    createdAt: now,
    expiresAt,
    lastUsedAt: now,
  });
  await cloudEnv.DB.prepare(
    "UPDATE invitations SET first_used_at = COALESCE(first_used_at, ?), last_used_at = ? WHERE token_hash = ?",
  ).bind(now.getTime(), now.getTime(), tokenHash).run();

  return privateJson({ exchanged: true, expiresAt: expiresAt.toISOString() }, {
    headers: { "set-cookie": inviteSessionCookie(secret, secureRequest(request)) },
  });
}
