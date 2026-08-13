import { and, eq, inArray } from "drizzle-orm";
import { getDb } from "../../../db";
import { boardImages, boards, images } from "../../../db/schema";
import { privateJson, resolveViewScope, unauthorized } from "../../../lib/cloud";
import { ensureSchema } from "../../../lib/schema";

export async function POST(request: Request) {
  await ensureSchema();
  const scope = await resolveViewScope(request);
  if (!scope) return unauthorized();

  let payload: { name?: unknown; imageIds?: unknown };
  try {
    payload = await request.json() as { name?: unknown; imageIds?: unknown };
  } catch {
    return privateJson({ error: "invalid request" }, { status: 400 });
  }
  if (!Array.isArray(payload.imageIds) || payload.imageIds.length > 100) {
    return privateJson({ error: "invalid request" }, { status: 400 });
  }
  const imageIds = [...new Set(payload.imageIds.filter((value): value is string => typeof value === "string" && value.length > 0 && value.length <= 100))];
  if (!imageIds.length || imageIds.length !== payload.imageIds.length) return privateJson({ error: "invalid request" }, { status: 400 });

  const id = crypto.randomUUID();
  const name = typeof payload.name === "string" ? payload.name.trim().slice(0, 80) || "new board" : "new board";
  const createdAt = new Date();
  const db = getDb();
  const deviceId = scope.libraryId;
  const ownedImages = await db.select({ id: images.id }).from(images).where(and(eq(images.deviceId, deviceId), inArray(images.id, imageIds)));
  if (ownedImages.length !== imageIds.length) return privateJson({ error: "images not found" }, { status: 400 });
  await db.insert(boards).values({ id, deviceId, name, createdAt });
  await db.insert(boardImages).values(imageIds.map((imageId, position) => ({ boardId: id, imageId, position })));

  return privateJson({ id, saved: true }, { status: 201 });
}
