// Scenario files (.elabs): everything a share link carries, plus the uploaded pictures and the
// election-night setup, in one compressed file that opens without a server.
//
// Layout: "ELABS" (5 bytes), version (1 byte), flags (1 byte; bit 0 = the rest is deflate-raw),
// then the body. The body is a 4-byte little-endian length, that many bytes of JSON, and the
// pictures as raw bytes one after another (a picture costs its file size, not base64's 4/3).
// The JSON lists each picture as [mime type, offset, length] into that tail.

export const ELABS_EXT = ".elabs";
export const ELABS_MIME = "application/x-electoral-abomination";
const MAGIC = [0x45, 0x4c, 0x41, 0x42, 0x53]; // "ELABS"
const VERSION = 1;
const DEFLATED = 1;

export interface Scenario {
  /** the compact settings object a share link encodes (only what differs from the defaults) */
  settings: Record<string, unknown>;
  /** uploaded pictures by key, as data: URLs */
  pictures: Record<string, string>;
  /** election night: look, host edits, seed and polling miss, when changed */
  night?: Record<string, unknown>;
}

const enc = new TextEncoder();
const dec = new TextDecoder();

function dataUrlBytes(url: string): { mime: string; bytes: Uint8Array } | null {
  const m = /^data:([^;,]*)(;base64)?,(.*)$/s.exec(url);
  if (!m) return null;
  const mime = m[1] || "application/octet-stream";
  if (!m[2]) return { mime, bytes: enc.encode(decodeURIComponent(m[3])) };
  const bin = atob(m[3]);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return { mime, bytes };
}

function bytesDataUrl(mime: string, bytes: Uint8Array): string {
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return `data:${mime};base64,${btoa(bin)}`;
}

async function pipe(bytes: Uint8Array, stream: CompressionStream | DecompressionStream): Promise<Uint8Array> {
  const out = new Response(new Blob([bytes as BlobPart]).stream().pipeThrough(stream));
  return new Uint8Array(await out.arrayBuffer());
}

const canCompress = () => typeof CompressionStream !== "undefined" && typeof DecompressionStream !== "undefined";

/** Write a scenario as the bytes of an .elabs file. */
export async function encodeElabs(sc: Scenario): Promise<Uint8Array> {
  const blobs: Uint8Array[] = [];
  let offset = 0;
  const pics: Record<string, unknown> = {};
  for (const [key, url] of Object.entries(sc.pictures)) {
    const b = dataUrlBytes(url);
    if (!b) {
      pics[key] = url; // not a data URL (shouldn't happen): keep it as text
      continue;
    }
    pics[key] = [b.mime, offset, b.bytes.length];
    blobs.push(b.bytes);
    offset += b.bytes.length;
  }
  const head: Record<string, unknown> = { app: "electoral-abomination", v: VERSION, saved: new Date().toISOString(), s: sc.settings };
  if (Object.keys(pics).length) head.p = pics;
  if (sc.night && Object.keys(sc.night).length) head.n = sc.night;
  const json = enc.encode(JSON.stringify(head));
  const body = new Uint8Array(4 + json.length + offset);
  new DataView(body.buffer).setUint32(0, json.length, true);
  body.set(json, 4);
  let at = 4 + json.length;
  for (const b of blobs) {
    body.set(b, at);
    at += b.length;
  }
  const deflate = canCompress();
  const packed = deflate ? await pipe(body, new CompressionStream("deflate-raw")) : body;
  const file = new Uint8Array(MAGIC.length + 2 + packed.length);
  file.set(MAGIC, 0);
  file[5] = VERSION;
  file[6] = deflate ? DEFLATED : 0;
  file.set(packed, 7);
  return file;
}

export class ElabsError extends Error {
  reason: "notElabs" | "newer" | "broken";
  constructor(reason: "notElabs" | "newer" | "broken") {
    super(reason);
    this.reason = reason;
  }
}

/** Read the bytes of an .elabs file. Throws ElabsError when it isn't one or is damaged. */
export async function decodeElabs(file: Uint8Array): Promise<Scenario> {
  if (file.length < 7 || MAGIC.some((b, i) => file[i] !== b)) throw new ElabsError("notElabs");
  if (file[5] > VERSION) throw new ElabsError("newer");
  let body: Uint8Array;
  try {
    body = file[6] & DEFLATED ? await pipe(file.subarray(7), new DecompressionStream("deflate-raw")) : file.subarray(7);
  } catch {
    throw new ElabsError("broken");
  }
  if (body.length < 4) throw new ElabsError("broken");
  const len = new DataView(body.buffer, body.byteOffset, body.byteLength).getUint32(0, true);
  if (4 + len > body.length) throw new ElabsError("broken");
  let head: Record<string, unknown>;
  try {
    head = JSON.parse(dec.decode(body.subarray(4, 4 + len)));
  } catch {
    throw new ElabsError("broken");
  }
  if (!head || typeof head !== "object" || head.app !== "electoral-abomination") throw new ElabsError("notElabs");
  const tail = body.subarray(4 + len);
  const pictures: Record<string, string> = {};
  const p = head.p && typeof head.p === "object" ? (head.p as Record<string, unknown>) : {};
  for (const [key, v] of Object.entries(p)) {
    if (typeof v === "string") {
      if (v.startsWith("data:image/")) pictures[key] = v;
      continue;
    }
    if (!Array.isArray(v)) continue;
    const [mime, off, n] = v;
    if (typeof mime !== "string" || !/^image\/[a-z0-9.+-]+$/i.test(mime) || typeof off !== "number" || typeof n !== "number") continue;
    if (off < 0 || n < 0 || off + n > tail.length) continue;
    pictures[key] = bytesDataUrl(mime, tail.subarray(off, off + n));
  }
  const settings = head.s && typeof head.s === "object" && !Array.isArray(head.s) ? (head.s as Record<string, unknown>) : {};
  const night = head.n && typeof head.n === "object" && !Array.isArray(head.n) ? (head.n as Record<string, unknown>) : undefined;
  return { settings, pictures, ...(night ? { night } : {}) };
}

/** A file name for a scenario saved now: "Electoral Abomination 2026-12-03 2251.elabs". */
export function elabsName(now = new Date()): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `Electoral Abomination ${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())} ${p(now.getHours())}${p(now.getMinutes())}${ELABS_EXT}`;
}
