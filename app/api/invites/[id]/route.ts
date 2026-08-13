import { and, eq } from "drizzle-orm";
import { getDb } from "../../../../db";
import { invitations, inviteSessions } from "../../../../db/schema";
import { forbidden, notFound, privateJson, resolveViewScope, unauthorized } from "../../../../lib/cloud";
import { isInviteToken } from "../../../../lib/invite";
import { canManageLibrary } from "../../../../lib/permissions";
import { ensureSchema } from "../../../../lib/schema";

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  await ensureSchema();
  const scope = await resolveViewScope(request);
  if (!scope) return unauthorized();
  if (!canManageLibrary(scope)) return forbidden();
  const { id } = await context.params;
  if (!isInviteToken(id)) return notFound();
  const now = new Date();
  const result = await getDb().update(invitations)
    .set({ revokedAt: now })
    .where(and(eq(invitations.tokenHash, id), eq(invitations.createdByDeviceId, scope.libraryId)));
  if (!result.meta.changes) return notFound();
  await getDb().delete(inviteSessions).where(eq(inviteSessions.tokenHash, id));
  return privateJson({ id, revoked: true, revokedAt: now.toISOString() });
}
