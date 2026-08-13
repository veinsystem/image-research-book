export const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
export const MAX_IMAGE_DIMENSION = 12_000;
export const MAX_IMAGE_PIXELS = 40_000_000;
export const IMAGE_READ_TIMEOUT_MS = 8_000;

type SupportedImage = {
  bytes: Uint8Array;
  contentType: "image/jpeg" | "image/png";
  extension: "jpg" | "png";
  width: number;
  height: number;
};

export class ImageValidationError extends Error {
  readonly code: "empty" | "too_large" | "unsupported" | "corrupt" | "dimensions" | "timeout";

  constructor(code: "empty" | "too_large" | "unsupported" | "corrupt" | "dimensions" | "timeout") {
    super("image rejected");
    this.code = code;
  }
}

function readU32(bytes: Uint8Array, offset: number) {
  return ((bytes[offset] << 24) | (bytes[offset + 1] << 16) | (bytes[offset + 2] << 8) | bytes[offset + 3]) >>> 0;
}

function concat(parts: Uint8Array[]) {
  const length = parts.reduce((sum, part) => sum + part.byteLength, 0);
  const output = new Uint8Array(length);
  let offset = 0;
  for (const part of parts) {
    output.set(part, offset);
    offset += part.byteLength;
  }
  return output;
}

function crc32(bytes: Uint8Array) {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function assertDimensions(width: number, height: number) {
  if (!width || !height || width > MAX_IMAGE_DIMENSION || height > MAX_IMAGE_DIMENSION || width * height > MAX_IMAGE_PIXELS) {
    throw new ImageValidationError("dimensions");
  }
}

function validatePng(input: Uint8Array): SupportedImage {
  const signature = [137, 80, 78, 71, 13, 10, 26, 10];
  if (input.byteLength < 33 || !signature.every((value, index) => input[index] === value)) {
    throw new ImageValidationError("unsupported");
  }
  const parts = [input.slice(0, 8)];
  let offset = 8;
  let width = 0;
  let height = 0;
  let ended = false;
  let seenImageData = false;
  const metadataChunks = new Set(["eXIf", "tEXt", "zTXt", "iTXt"]);
  while (offset + 12 <= input.byteLength) {
    const length = readU32(input, offset);
    const end = offset + 12 + length;
    if (end > input.byteLength) throw new ImageValidationError("corrupt");
    const type = String.fromCharCode(...input.slice(offset + 4, offset + 8));
    const expectedCrc = readU32(input, end - 4);
    const actualCrc = crc32(input.slice(offset + 4, end - 4));
    if (expectedCrc !== actualCrc) throw new ImageValidationError("corrupt");
    if (type === "IHDR") {
      if (length !== 13) throw new ImageValidationError("corrupt");
      width = readU32(input, offset + 8);
      height = readU32(input, offset + 12);
    }
    if (type === "IDAT") seenImageData = true;
    if (!metadataChunks.has(type)) parts.push(input.slice(offset, end));
    offset = end;
    if (type === "IEND") {
      ended = true;
      break;
    }
  }
  if (!ended || !seenImageData) throw new ImageValidationError("corrupt");
  assertDimensions(width, height);
  return { bytes: concat(parts), contentType: "image/png", extension: "png", width, height };
}

const JPEG_SOF_MARKERS = new Set([0xc0]);

function validateJpegScan(input: Uint8Array, start: number) {
  let hasData = false;
  for (let offset = start; offset < input.byteLength - 2; offset += 1) {
    if (input[offset] !== 0xff) {
      hasData = true;
      continue;
    }
    const next = input[offset + 1];
    if (next === 0x00 || (next >= 0xd0 && next <= 0xd7)) {
      offset += 1;
      continue;
    }
    throw new ImageValidationError("corrupt");
  }
  if (!hasData) throw new ImageValidationError("corrupt");
}

function validateJpeg(input: Uint8Array): SupportedImage {
  if (input.byteLength < 4 || input[0] !== 0xff || input[1] !== 0xd8 || input.at(-2) !== 0xff || input.at(-1) !== 0xd9) {
    throw new ImageValidationError("unsupported");
  }
  const parts = [input.slice(0, 2)];
  let offset = 2;
  let width = 0;
  let height = 0;
  let seenScan = false;
  while (offset + 1 < input.byteLength) {
    if (input[offset] !== 0xff) throw new ImageValidationError("corrupt");
    while (input[offset] === 0xff) offset += 1;
    const marker = input[offset];
    const markerStart = offset - 1;
    offset += 1;
    if (marker === 0xd9) {
      parts.push(input.slice(markerStart, offset));
      break;
    }
    if (marker >= 0xd0 && marker <= 0xd7) {
      parts.push(input.slice(markerStart, offset));
      continue;
    }
    if (offset + 2 > input.byteLength) throw new ImageValidationError("corrupt");
    const length = (input[offset] << 8) | input[offset + 1];
    const end = offset + length;
    if (length < 2 || end > input.byteLength) throw new ImageValidationError("corrupt");
    if (marker === 0xda) {
      if (length < 6) throw new ImageValidationError("corrupt");
      validateJpegScan(input, end);
      seenScan = true;
      parts.push(input.slice(markerStart));
      offset = input.byteLength;
      break;
    }
    if (JPEG_SOF_MARKERS.has(marker)) {
      if (length < 7) throw new ImageValidationError("corrupt");
      height = (input[offset + 3] << 8) | input[offset + 4];
      width = (input[offset + 5] << 8) | input[offset + 6];
    }
    const containsMetadata = marker === 0xe1 || marker === 0xed || marker === 0xfe;
    if (!containsMetadata) parts.push(input.slice(markerStart, end));
    offset = end;
  }
  if (!seenScan) throw new ImageValidationError("corrupt");
  assertDimensions(width, height);
  return { bytes: concat(parts), contentType: "image/jpeg", extension: "jpg", width, height };
}

export function sanitizeAndValidateImage(input: Uint8Array, declaredContentType: string): SupportedImage {
  if (!input.byteLength) throw new ImageValidationError("empty");
  if (input.byteLength > MAX_IMAGE_BYTES) throw new ImageValidationError("too_large");
  const normalized = declaredContentType.split(";")[0].trim().toLowerCase();
  const result = input[0] === 0x89 ? validatePng(input) : validateJpeg(input);
  if (result.contentType !== normalized) throw new ImageValidationError("unsupported");
  return result;
}

export async function readRequestBody(request: Request, timeoutMs = IMAGE_READ_TIMEOUT_MS) {
  if (!request.body) throw new ImageValidationError("empty");
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new ImageValidationError("timeout")), timeoutMs);
  });
  try {
    while (true) {
      const result = await Promise.race([reader.read(), timeout]);
      if (result.done) break;
      size += result.value.byteLength;
      if (size > MAX_IMAGE_BYTES) throw new ImageValidationError("too_large");
      chunks.push(result.value);
    }
    return concat(chunks);
  } finally {
    if (timer) clearTimeout(timer);
    reader.releaseLock();
  }
}
