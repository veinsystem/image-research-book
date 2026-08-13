import assert from "node:assert/strict";
import test from "node:test";
import { buildShortcutEndpoint, LEGACY_DEVICE_ID, resolveDeviceId } from "../lib/device-id.ts";

const allowed16 = "Aa0_-Aa0_-Aa0_-A";
const allowed80 = "A0_-".repeat(20);
const validHeader = "header_device_123";

test("defaults missing, empty, and invalid device ids to legacy", () => {
  assert.equal(resolveDeviceId(null), LEGACY_DEVICE_ID);
  assert.equal(resolveDeviceId(undefined), LEGACY_DEVICE_ID);
  assert.equal(resolveDeviceId(""), LEGACY_DEVICE_ID);
  assert.equal(resolveDeviceId("   "), LEGACY_DEVICE_ID);
  assert.equal(resolveDeviceId("a".repeat(15)), LEGACY_DEVICE_ID);
  assert.equal(resolveDeviceId("a".repeat(81)), LEGACY_DEVICE_ID);
  assert.equal(resolveDeviceId("invalid.device-id"), LEGACY_DEVICE_ID);
  assert.equal(resolveDeviceId("invalid/device-id"), LEGACY_DEVICE_ID);
  assert.equal(resolveDeviceId("invalid device-id"), LEGACY_DEVICE_ID);
});

test("accepts the allowed characters at the 16 and 80 character boundaries", () => {
  assert.equal(allowed16.length, 16);
  assert.equal(allowed80.length, 80);
  assert.equal(resolveDeviceId(allowed16), allowed16);
  assert.equal(resolveDeviceId(allowed80), allowed80);
  assert.equal(resolveDeviceId(`  ${allowed16}  `), allowed16);
});

test("keeps URL priority and only falls back to the header when URL is empty", () => {
  assert.equal(resolveDeviceId(allowed16, validHeader), allowed16);
  assert.equal(resolveDeviceId(null, validHeader), validHeader);
  assert.equal(resolveDeviceId("", validHeader), validHeader);
  assert.equal(resolveDeviceId("   ", validHeader), validHeader);
  assert.equal(resolveDeviceId("invalid.device-id", validHeader), LEGACY_DEVICE_ID);
  assert.equal(resolveDeviceId(null, "invalid.header.id"), LEGACY_DEVICE_ID);
});

test("builds pair endpoints for the same resolved legacy or explicit device", () => {
  const origin = "https://example.invalid";
  const access = "view token/+";
  const legacyEndpoint = new URL(buildShortcutEndpoint(origin, access, LEGACY_DEVICE_ID));
  const explicitEndpoint = new URL(buildShortcutEndpoint(origin, access, allowed16));

  assert.equal(legacyEndpoint.origin, origin);
  assert.equal(legacyEndpoint.pathname, "/api/images");
  assert.equal(legacyEndpoint.searchParams.get("access"), access);
  assert.equal(legacyEndpoint.searchParams.get("device"), LEGACY_DEVICE_ID);
  assert.equal(resolveDeviceId(legacyEndpoint.searchParams.get("device")), LEGACY_DEVICE_ID);

  assert.equal(explicitEndpoint.searchParams.get("access"), access);
  assert.equal(explicitEndpoint.searchParams.get("device"), allowed16);
  assert.equal(resolveDeviceId(explicitEndpoint.searchParams.get("device")), allowed16);
});
