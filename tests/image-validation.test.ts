import assert from "node:assert/strict";
import test from "node:test";
import {
  ImageValidationError,
  MAX_IMAGE_BYTES,
  readRequestBody,
  sanitizeAndValidateImage,
} from "../lib/image-validation.ts";

function u32(value: number) {
  return Uint8Array.from([(value >>> 24) & 255, (value >>> 16) & 255, (value >>> 8) & 255, value & 255]);
}

function crc32(bytes: Uint8Array) {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data = new Uint8Array()) {
  const body = Uint8Array.from([...new TextEncoder().encode(type), ...data]);
  return Uint8Array.from([...u32(data.length), ...body, ...u32(crc32(body))]);
}

function png(width = 2, height = 2, metadata = true) {
  const header = Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Uint8Array.from([...u32(width), ...u32(height), 8, 2, 0, 0, 0]);
  return Uint8Array.from([
    ...header,
    ...chunk("IHDR", ihdr),
    ...(metadata ? chunk("eXIf", Uint8Array.from([71, 80, 83])) : []),
    ...chunk("IDAT", Uint8Array.from([1, 2, 3])),
    ...chunk("IEND"),
  ]);
}

function jpeg(width = 3, height = 2, metadata = true) {
  const app1 = metadata ? [0xff, 0xe1, 0x00, 0x08, 0x45, 0x78, 0x69, 0x66, 1, 2] : [];
  const sof = [0xff, 0xc0, 0x00, 0x0b, 8, (height >> 8) & 255, height & 255, (width >> 8) & 255, width & 255, 1, 1, 0x11, 0];
  const scan = [0xff, 0xda, 0x00, 0x08, 1, 1, 0, 0, 63, 0, 0x2a, 0xff, 0xd9];
  return Uint8Array.from([0xff, 0xd8, ...app1, ...sof, ...scan]);
}

test("accepts a PNG from magic bytes and strips EXIF chunks", () => {
  const input = png();
  const result = sanitizeAndValidateImage(input, "image/png");
  assert.equal(result.width, 2);
  assert.equal(result.height, 2);
  assert.ok(result.bytes.byteLength < input.byteLength);
  assert.doesNotMatch(new TextDecoder().decode(result.bytes), /eXIf|GPS/);
});

test("accepts a JPEG and strips EXIF/IPTC metadata segments", () => {
  const input = jpeg();
  const result = sanitizeAndValidateImage(input, "image/jpeg");
  assert.equal(result.width, 3);
  assert.equal(result.height, 2);
  assert.ok(result.bytes.byteLength < input.byteLength);
  assert.doesNotMatch(new TextDecoder().decode(result.bytes), /Exif/);
});

test("rejects a declared MIME that does not match magic bytes", () => {
  assert.throws(() => sanitizeAndValidateImage(png(), "image/jpeg"), (error: unknown) => error instanceof ImageValidationError && error.code === "unsupported");
});

test("rejects non-images and zero-byte payloads", () => {
  assert.throws(() => sanitizeAndValidateImage(new TextEncoder().encode("not an image"), "image/png"), ImageValidationError);
  assert.throws(() => sanitizeAndValidateImage(new Uint8Array(), "image/png"), (error: unknown) => error instanceof ImageValidationError && error.code === "empty");
});

test("rejects truncated PNG and JPEG payloads", () => {
  assert.throws(() => sanitizeAndValidateImage(png().slice(0, 30), "image/png"), ImageValidationError);
  assert.throws(() => sanitizeAndValidateImage(jpeg().slice(0, -2), "image/jpeg"), ImageValidationError);
});

test("rejects PNG checksum corruption and invalid JPEG scan markers", () => {
  const corruptPng = png();
  corruptPng[corruptPng.length - 1] ^= 1;
  assert.throws(() => sanitizeAndValidateImage(corruptPng, "image/png"), ImageValidationError);
  const validJpeg = jpeg();
  const corruptJpeg = Uint8Array.from([...validJpeg.slice(0, -2), 0xff, 0xe1, ...validJpeg.slice(-2)]);
  assert.throws(() => sanitizeAndValidateImage(corruptJpeg, "image/jpeg"), ImageValidationError);
});

test("rejects dimensions and payloads over the configured limits", () => {
  assert.throws(() => sanitizeAndValidateImage(png(12_001, 1), "image/png"), (error: unknown) => error instanceof ImageValidationError && error.code === "dimensions");
  assert.throws(() => sanitizeAndValidateImage(new Uint8Array(MAX_IMAGE_BYTES + 1), "image/png"), (error: unknown) => error instanceof ImageValidationError && error.code === "too_large");
});

test("times out a stalled upload stream", async () => {
  const stream = new ReadableStream<Uint8Array>({ start() {} });
  const request = new Request("https://example.invalid/api/images", { method: "POST", body: stream, duplex: "half" } as RequestInit & { duplex: string });
  await assert.rejects(readRequestBody(request, 5), (error: unknown) => error instanceof ImageValidationError && error.code === "timeout");
});
