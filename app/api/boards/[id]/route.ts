import { and, eq } from "drizzle-orm";
import { getDb } from "../../../../db";
import { boards } from "../../../../db/schema";
import { forbidden, notFound, privateJson, resolveViewScope, unauthorized } from "../../../../lib/cloud";
import { canManageLibrary } from "../../../../lib/permissions";
import { ensureSchema } from "../../../../lib/schema";

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  await ensureSchema();
  const scope = await resolveViewScope(request);
  if (!scope) return unauthorized();
  if (!canManageLibrary(scope)) return forbidden();
  const { id } = await context.params;
  const result = await getDb().delete(boards).where(and(eq(boards.id, id), eq(boards.deviceId, scope.libraryId)));
  if (!result.meta.changes) return notFound();
  return privateJson({ id, deleted: true });
}
