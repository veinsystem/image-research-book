import { LEGACY_DEVICE_ID } from "../../../lib/device-id";
import { cloudEnv, privateJson, resolveViewScope, unauthorized } from "../../../lib/cloud";
import { ensureSchema } from "../../../lib/schema";

export async function GET(request: Request) {
  await ensureSchema();
  const scope = await resolveViewScope(request);
  if (!scope) return unauthorized();
  return privateJson({
    shortcutUrl: cloudEnv.SHORTCUT_URL || null,
    dedicated: scope.libraryId !== LEGACY_DEVICE_ID,
    deviceId: scope.libraryId,
    inviteName: scope.inviteName,
    accessMode: scope.mode,
  });
}
