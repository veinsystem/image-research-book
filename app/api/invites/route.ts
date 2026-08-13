import { desc, eq } from "drizzle-orm";
import { getDb } from "../../../db";
import { invitations } from "../../../db/schema";
import { buildInviteShortcutEndpoint, buildInviteUrl, createInviteSecret, hashInviteToken, normalizeInviteName } from "../../../lib/invite";
import { forbidden, privateJson, resolveViewScope, unauthorized } from "../../../lib/cloud";
import { canManageLibrary } from "../../../lib/permissions";
import { ensureSchema } from "../../../lib/schema";

export async function POST(request: Request) {
  await ensureSchema();
  const scope = await resolveViewScope(request);
  if (!scope) return unauthorized();
  if (!canManageLibrary(scope)) return forbidden();

  let payload: { displayName?: unknown; expiresInDays?: unknown } = {};
  try {
    payload = await request.json() as { displayName?: unknown };
  } catch {
    return privateJson({ error: "invalid request" }, { status: 400 });
  }

  const displayName = normalizeInviteName(payload.displayName);
  const requestedDays = typeof payload.expiresInDays === "number" ? Math.floor(payload.expiresInDays) : 7;
  const expiresInDays = Math.min(30, Math.max(1, requestedDays));
  const inviteToken = createInviteSecret();
  const tokenHash = await hashInviteToken(inviteToken);
  const deviceId = createInviteSecret();
  const createdAt = new Date();
  const expiresAt = new Date(createdAt.getTime() + expiresInDays * 24 * 60 * 60 * 1000);
  await getDb().insert(invitations).values({
    tokenHash,
    deviceId,
    displayName,
    createdByDeviceId: scope.libraryId,
    createdAt,
    expiresAt,
  });

  const url = new URL(request.url);
  return privateJson({
    displayName,
    inviteUrl: buildInviteUrl(url.origin, inviteToken),
    shortcutEndpoint: buildInviteShortcutEndpoint(url.origin, inviteToken),
    createdAt: createdAt.toISOString(),
    expiresAt: expiresAt.toISOString(),
  }, { status: 201 });
}

export async function GET(request: Request) {
  await ensureSchema();
  const scope = await resolveViewScope(request);
  if (!scope) return unauthorized();
  if (!canManageLibrary(scope)) return forbidden();
  const rows = await getDb().select({
    id: invitations.tokenHash,
    displayName: invitations.displayName,
    createdAt: invitations.createdAt,
    expiresAt: invitations.expiresAt,
    firstUsedAt: invitations.firstUsedAt,
    lastUsedAt: invitations.lastUsedAt,
    revokedAt: invitations.revokedAt,
  }).from(invitations)
    .where(eq(invitations.createdByDeviceId, scope.libraryId))
    .orderBy(desc(invitations.createdAt));
  return privateJson({ invites: rows.map((row) => ({
    ...row,
    createdAt: row.createdAt.toISOString(),
    expiresAt: row.expiresAt.toISOString(),
    firstUsedAt: row.firstUsedAt?.toISOString() ?? null,
    lastUsedAt: row.lastUsedAt?.toISOString() ?? null,
    revokedAt: row.revokedAt?.toISOString() ?? null,
  })) });
}
