// cutest-dog-picture-01-v2 — Cutest Dog Picture Showdown entry.
//
// The picture this entry ships is a photorealistic Samoyed puppy:
// a tiny white fluffball laughing with its tongue out, wearing a
// hand-knitted mustard-yellow scarf, sitting in golden autumn maple
// leaves under warm sunset light. It was generated as a real-looking
// photograph and stored in this repo as entry.png.
//
// At runtime this program is deliberately boring: it reads the stored
// picture, proves it is a complete PNG inside the competition gates
// (at most 1 MiB, at most 1024 px on the long side), and copies those
// exact bytes to $MAKEFUN_OUTPUT_DIR/entry.png. No drawing, no
// network, no clock, no randomness — two runs write identical bytes.

import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const PICTURE_FILE = "entry.png";

// Competition gates for the single picture the judge receives.
const LIMITS = { bytes: 1_048_576, side: 1024 } as const;

// The first eight bytes of every PNG file, in order.
const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function here(): string {
  return dirname(fileURLToPath(import.meta.url));
}

function digest(bytes: Buffer): string {
  return createHash("sha256").update(bytes).digest("hex");
}

function loadPicture(): Buffer {
  const path = resolve(here(), PICTURE_FILE);
  try {
    return readFileSync(path);
  } catch {
    throw new Error(`cannot read the shipped picture at ${path}`);
  }
}

function measurePng(bytes: Buffer): { width: number; height: number } {
  // Layout of a PNG head: 8 magic bytes, 4-byte chunk length, the
  // letters "IHDR", then width and height as big-endian uint32s.
  // The file must also end with the 12-byte IEND chunk (zero length,
  // the letters IEND, and its CRC), or the picture is truncated.
  if (bytes.length < 33) {
    throw new Error("shipped picture is too short to be a PNG");
  }
  if (!bytes.subarray(0, 8).equals(PNG_MAGIC)) {
    throw new Error("shipped picture does not start with the PNG magic");
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes.toString("ascii", 12, 16) !== "IHDR") {
    throw new Error("shipped picture has no IHDR chunk");
  }
  const width = view.getUint32(16, false);
  const height = view.getUint32(20, false);
  if (width === 0 || height === 0) {
    throw new Error("shipped picture has a zero dimension");
  }
  const tail = bytes.subarray(bytes.length - 12);
  if (tail.readUInt32BE(0) !== 0 || tail.toString("ascii", 4, 8) !== "IEND") {
    throw new Error("shipped picture has no IEND trailer: looks truncated");
  }
  return { width, height };
}

function guard(bytes: Buffer, size: { width: number; height: number }): void {
  if (bytes.length > LIMITS.bytes) {
    throw new Error(
      `shipped picture is ${bytes.length} bytes, over the ${LIMITS.bytes} byte cap`,
    );
  }
  const longSide = Math.max(size.width, size.height);
  if (longSide > LIMITS.side) {
    throw new Error(
      `shipped picture is ${size.width}x${size.height}, long side over the ${LIMITS.side} px cap`,
    );
  }
}

function publish(bytes: Buffer): string {
  const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";
  mkdirSync(outDir, { recursive: true });
  const target = resolve(outDir, PICTURE_FILE);
  writeFileSync(target, bytes);

  // Read the copy back and compare hashes: the judge must receive
  // exactly the bytes that ship in this repo, nothing more or less.
  const written = readFileSync(target);
  if (!written.equals(bytes)) {
    throw new Error(`bytes written to ${target} differ from the shipped picture`);
  }
  return target;
}

function main(): void {
  const picture = loadPicture();
  const size = measurePng(picture);
  guard(picture, size);
  const target = publish(picture);
  // Print the full digest so the bundle/check step can confirm the
  // judge received exactly the bytes that ship in this repo.
  console.log(
    `cutest-dog-picture-01-v2: wrote ${target} ` +
      `(${size.width}x${size.height}, ${picture.length} bytes, ` +
      `sha256 ${digest(picture)})`,
  );
}

try {
  main();
} catch (error) {
  console.error(
    `cutest-dog-picture-01-v2: ${error instanceof Error ? error.message : error}`,
  );
  process.exit(1);
}
