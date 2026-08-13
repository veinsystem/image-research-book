import { asc, desc, eq, inArray } from "drizzle-orm";
import { getDb } from "../../../db";
import { boardImages, boards, images } from "../../../db/schema";
import { privateJson, resolveViewScope, suppliedToken, unauthorized } from "../../../lib/cloud";
import { ensureSchema } from "../../../lib/schema";

export async function GET(request: Request) {
  await ensureSchema();
  const scope = await resolveViewScope(request);
  if (!scope) return unauthorized();
  const db = getDb();
  const deviceId = scope.libraryId;
  const [allImageRows, boardRows] = await Promise.all([
    db.select().from(images).where(eq(images.deviceId, deviceId)).orderBy(desc(images.createdAt)),
    db.select().from(boards).where(eq(boards.deviceId, deviceId)).orderBy(desc(boards.createdAt)),
  ]);
  const boardIds = boardRows.map((board) => board.id);
  const linkRows = boardIds.length
    ? await db.select().from(boardImages).where(inArray(boardImages.boardId, boardIds)).orderBy(asc(boardImages.position))
    : [];
  const query = new URL(request.url).searchParams.get("q")?.trim().toLocaleLowerCase().slice(0, 80) ?? "";
  const imageRows = query
    ? allImageRows.filter((image) => `${image.title}\n${image.tags}`.toLocaleLowerCase().includes(query))
    : allImageRows;
  const imageCredential = scope.mode === "invite"
    ? ""
    : `access=${encodeURIComponent(suppliedToken(request))}&device=${encodeURIComponent(deviceId)}`;

  return privateJson({
    images: imageRows.map((image) => ({
      id: image.id,
      title: image.title,
      tags: JSON.parse(image.tags) as string[],
      createdAt: image.createdAt.toISOString(),
      src: imageCredential ? `/api/images/${image.id}?${imageCredential}` : `/api/images/${image.id}`,
    })),
    boards: boardRows.map((board) => ({
      id: board.id,
      name: board.name,
      createdAt: board.createdAt.toISOString(),
      imageIds: linkRows.filter((link) => link.boardId === board.id).map((link) => link.imageId),
    })),
  });
}
