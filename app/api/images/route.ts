import { getDb } from "../../../db";
import { images } from "../../../db/schema";
import { cloudEnv, privateJson, resolveCaptureScope, unauthorized } from "../../../lib/cloud";
import { ImageValidationError, MAX_IMAGE_BYTES, readRequestBody, sanitizeAndValidateImage } from "../../../lib/image-validation";
import { ensureSchema } from "../../../lib/schema";
import { persistImageAtomically, StorageCommitError } from "../../../lib/storage-safety";

function filenameFromRequest(request: Request) {
  const encoded = request.headers.get("x-file-name") || `screenshot-${new Date().toISOString()}.png`;
  try {
    return decodeURIComponent(encoded).slice(0, 180);
  } catch {
    return encoded.slice(0, 180);
  }
}

function titleFromFilename(filename: string) {
  return filename.replace(/\.[^/.]+$/, "").trim() || "untitled";
}

function inferTags(filename: string) {
  const source = filename.toLowerCase();
  const tags = new Set<string>();
  if (/screen|screenshot|capture/.test(source)) tags.add("screenshot");
  if (/type|font|logo|letter/.test(source)) tags.add("type");
  if (/room|space|interior/.test(source)) tags.add("space");
  if (/fabric|linen|wood|stone|material/.test(source)) tags.add("material");
  return [...tags].slice(0, 2).length ? [...tags].slice(0, 2) : ["untagged"];
}

function validationResponse(error: ImageValidationError) {
  if (error.code === "too_large") return privateJson({ error: "image rejected" }, { status: 413 });
  if (error.code === "unsupported") return privateJson({ error: "image rejected" }, { status: 415 });
  if (error.code === "dimensions") return privateJson({ error: "image rejected" }, { status: 422 });
  if (error.code === "timeout") return privateJson({ error: "image rejected" }, { status: 408 });
  return privateJson({ error: "image rejected" }, { status: 400 });
}

export async function POST(request: Request) {
  await ensureSchema();
  const scope = await resolveCaptureScope(request);
  if (!scope) return unauthorized();

  const declaredLength = Number(request.headers.get("content-length") ?? 0);
  if (declaredLength > MAX_IMAGE_BYTES) {
    return privateJson({ error: "image rejected" }, { status: 413 });
  }

  const declaredContentType = request.headers.get("content-type") ?? "";
  let validated: ReturnType<typeof sanitizeAndValidateImage>;
  try {
    const input = await readRequestBody(request);
    validated = sanitizeAndValidateImage(input, declaredContentType);
  } catch (error) {
    if (error instanceof ImageValidationError) return validationResponse(error);
    return privateJson({ error: "image rejected" }, { status: 400 });
  }

  const id = crypto.randomUUID();
  const filename = filenameFromRequest(request);
  const createdAt = new Date();
  const objectKey = `libraries/${scope.libraryId}/${id}.${validated.extension}`;

  try {
    await persistImageAtomically({
      putObject: async () => {
        await cloudEnv.BUCKET.put(objectKey, validated.bytes, {
          httpMetadata: { contentType: validated.contentType, cacheControl: "private, max-age=0, no-store" },
          customMetadata: { filename },
        });
      },
      insertMetadata: async () => {
        await getDb().insert(images).values({
          id,
          deviceId: scope.libraryId,
          objectKey,
          title: titleFromFilename(filename),
          contentType: validated.contentType,
          tags: JSON.stringify(inferTags(filename)),
          createdAt,
        });
      },
      removeObject: async () => {
        await cloudEnv.BUCKET.delete(objectKey);
      },
    });
  } catch (error) {
    if (error instanceof StorageCommitError) {
      return privateJson({ error: "storage unavailable", cleanupPending: error.cleanupPending }, { status: 503 });
    }
    return privateJson({ error: "storage unavailable" }, { status: 503 });
  }

  return privateJson({ id, saved: true }, { status: 201 });
}
