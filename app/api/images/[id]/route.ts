import { and, eq } from "drizzle-orm";
import { getDb } from "../../../../db";
import { images } from "../../../../db/schema";
import { cloudEnv, forbidden, notFound, privateJson, resolveViewScope, unauthorized } from "../../../../lib/cloud";
import { canManageLibrary } from "../../../../lib/permissions";
import { ensureSchema } from "../../../../lib/schema";
import { deleteImageWithRecovery } from "../../../../lib/storage-safety";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  await ensureSchema();
  const scope = await resolveViewScope(request);
  if (!scope) return unauthorized();

  const { id } = await context.params;
  const [image] = await getDb().select().from(images).where(and(eq(images.id, id), eq(images.deviceId, scope.libraryId))).limit(1);
  if (!image) return notFound();

  const object = await cloudEnv.BUCKET.get(image.objectKey);
  if (!object) return notFound();

  const headers = new Headers();
  object.writeHttpMetadata(headers);
  headers.set("cache-control", "private, max-age=0, no-store");
  headers.set("content-disposition", `inline; filename="${image.id}"`);
  return new Response(object.body, { headers });
}

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  await ensureSchema();
  const scope = await resolveViewScope(request);
  if (!scope) return unauthorized();
  if (!canManageLibrary(scope)) return forbidden();

  const { id } = await context.params;
  const db = getDb();
  const deviceId = scope.libraryId;
  const [image] = await db.select().from(images).where(and(eq(images.id, id), eq(images.deviceId, deviceId))).limit(1);
  if (!image) return notFound();

  const result = await deleteImageWithRecovery({
    checkpointAndDeleteMetadata: async () => {
      await cloudEnv.DB.batch([
        cloudEnv.DB.prepare(
          "INSERT OR REPLACE INTO cleanup_jobs (object_key, device_id, reason, created_at, last_error) VALUES (?, ?, 'image-delete', ?, '')",
        ).bind(image.objectKey, deviceId, Date.now()),
        cloudEnv.DB.prepare("DELETE FROM images WHERE id = ? AND device_id = ?").bind(id, deviceId),
      ]);
    },
    removeObject: async () => {
      await cloudEnv.BUCKET.delete(image.objectKey);
    },
    clearCheckpoint: async () => {
      await cloudEnv.DB.prepare("DELETE FROM cleanup_jobs WHERE object_key = ?").bind(image.objectKey).run();
    },
  });
  return privateJson({ id, deleted: true, cleanupPending: result.cleanupPending }, { status: result.cleanupPending ? 202 : 200 });
}

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  await ensureSchema();
  const scope = await resolveViewScope(request);
  if (!scope) return unauthorized();
  let payload: { title?: unknown; tags?: unknown };
  try {
    payload = await request.json() as { title?: unknown; tags?: unknown };
  } catch {
    return privateJson({ error: "invalid request" }, { status: 400 });
  }
  const title = typeof payload.title === "string" ? payload.title.trim().slice(0, 120) : "";
  const tags = Array.isArray(payload.tags)
    ? [...new Set(payload.tags.filter((value): value is string => typeof value === "string").map((value) => value.trim()).filter(Boolean))].slice(0, 20)
    : [];
  if (!title || !tags.length || tags.some((tag) => tag.length > 40)) {
    return privateJson({ error: "invalid request" }, { status: 400 });
  }
  const { id } = await context.params;
  const result = await getDb().update(images)
    .set({ title, tags: JSON.stringify(tags) })
    .where(and(eq(images.id, id), eq(images.deviceId, scope.libraryId)));
  if (!result.meta.changes) return notFound();
  return privateJson({ id, updated: true });
}
