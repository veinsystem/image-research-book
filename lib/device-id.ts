export const LEGACY_DEVICE_ID = "legacy";

const DEVICE_ID_PATTERN = /^[A-Za-z0-9_-]{16,80}$/;

export function resolveDeviceId(urlValue: string | null | undefined, headerValue?: string | null) {
  const requestedDeviceId = urlValue?.trim() || headerValue?.trim() || "";
  return DEVICE_ID_PATTERN.test(requestedDeviceId) ? requestedDeviceId : LEGACY_DEVICE_ID;
}

export function buildShortcutEndpoint(origin: string, access: string, deviceId: string) {
  const params = new URLSearchParams({ access, device: resolveDeviceId(deviceId) });
  return `${origin}/api/images?${params.toString()}`;
}
