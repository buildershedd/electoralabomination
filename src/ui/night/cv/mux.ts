// Minimal video containers for the pre-rendered night: MP4 (for H.264) and WebM (for VP8/VP9).
// One video track, frames in order; the whole file is assembled at the end.

export interface Chunk {
  data: Uint8Array;
  key: boolean;
  /** presentation time, microseconds */
  ts: number;
}

// ── MP4 ──────────────────────────────────────────────────────────────────────
function u32(n: number) {
  return [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
}
const u16 = (n: number) => [(n >>> 8) & 255, n & 255];
const str = (s: string) => [...s].map((c) => c.charCodeAt(0));
function box(type: string, ...parts: (number[] | Uint8Array)[]): Uint8Array {
  const len = 8 + parts.reduce((a, p) => a + p.length, 0);
  const out = new Uint8Array(len);
  out.set(u32(len), 0);
  out.set(str(type), 4);
  let o = 8;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}
const full = (type: string, version: number, flags: number, ...parts: (number[] | Uint8Array)[]) => box(type, [version, (flags >> 16) & 255, (flags >> 8) & 255, flags & 255], ...parts);
const MATRIX = [...u32(0x10000), ...u32(0), ...u32(0), ...u32(0), ...u32(0x10000), ...u32(0), ...u32(0), ...u32(0), ...u32(0x40000000)];

/** an MP4 file from H.264 chunks (length-prefixed, as VideoEncoder gives with avc format "avc") */
export function mp4(chunks: Chunk[], avcC: Uint8Array, width: number, height: number, fps: number): Blob {
  const scale = Math.round(fps * 1000);
  const delta = 1000;
  const n = chunks.length;
  const dur = n * delta;
  const ftyp = box("ftyp", str("isom"), u32(512), str("isom"), str("iso2"), str("avc1"), str("mp41"));
  const dataLen = chunks.reduce((a, c) => a + c.data.length, 0);
  const mdatHead = new Uint8Array([...u32(8 + dataLen), ...str("mdat")]);
  const sizes: number[] = [];
  for (const c of chunks) sizes.push(...u32(c.data.length));
  const syncs: number[] = [];
  chunks.forEach((c, i) => c.key && syncs.push(...u32(i + 1)));
  // composition offsets, only if the encoder reordered frames
  const t0 = chunks[0]?.ts ?? 0;
  const offsets = chunks.map((c, i) => Math.round(((c.ts - t0) / 1e6) * scale) - i * delta);
  const reordered = offsets.some((o) => o !== 0);
  const ctts: number[] = [];
  if (reordered) {
    ctts.push(...u32(n));
    for (const o of offsets) ctts.push(...u32(1), ...u32(o >>> 0));
  }
  const avc1 = box(
    "avc1",
    [0, 0, 0, 0, 0, 0, ...u16(1), ...u16(0), ...u16(0), ...u32(0), ...u32(0), ...u32(0), ...u16(width), ...u16(height), ...u32(0x480000), ...u32(0x480000), ...u32(0), ...u16(1)],
    new Array(32).fill(0),
    [...u16(0x18), ...u16(0xffff)],
    box("avcC", avcC),
  );
  const stbl = box(
    "stbl",
    full("stsd", 0, 0, u32(1), avc1),
    full("stts", 0, 0, u32(1), u32(n), u32(delta)),
    ...(reordered ? [full("ctts", 1, 0, ctts)] : []),
    full("stss", 0, 0, u32(syncs.length / 4), syncs),
    full("stsc", 0, 0, u32(1), u32(1), u32(n), u32(1)),
    full("stsz", 0, 0, u32(0), u32(n), sizes),
    full("stco", 0, 0, u32(1), u32(ftyp.length + 8)),
  );
  const minf = box("minf", full("vmhd", 0, 1, [0, 0, 0, 0, 0, 0, 0, 0]), box("dinf", full("dref", 0, 0, u32(1), full("url ", 0, 1))), stbl);
  const mdia = box("mdia", full("mdhd", 0, 0, u32(0), u32(0), u32(scale), u32(dur), u16(0x55c4), u16(0)), full("hdlr", 0, 0, u32(0), str("vide"), u32(0), u32(0), u32(0), str("VideoHandler"), [0]), minf);
  const ms = Math.round((dur / scale) * 1000);
  const tkhd = full("tkhd", 0, 3, u32(0), u32(0), u32(1), u32(0), u32(ms), u32(0), u32(0), u16(0), u16(0), u16(0), u16(0), MATRIX, u32(width << 16), u32(height << 16));
  const mvhd = full("mvhd", 0, 0, u32(0), u32(0), u32(1000), u32(ms), u32(0x10000), u16(0x100), u16(0), u32(0), u32(0), MATRIX, new Array(24).fill(0), u32(2));
  const moov = box("moov", mvhd, box("trak", tkhd, mdia));
  return new Blob([ftyp, mdatHead, ...chunks.map((c) => c.data), moov] as BlobPart[], { type: "video/mp4" });
}

// ── WebM ─────────────────────────────────────────────────────────────────────
function vint(n: number): number[] {
  // 8-byte sizes everywhere: simple, and always big enough
  const out = [0x01];
  for (let i = 6; i >= 0; i--) out.push(Math.floor(n / 2 ** (8 * i)) & 255);
  return out;
}
function idBytes(id: number): number[] {
  const b: number[] = [];
  while (id > 0) {
    b.unshift(id & 255);
    id = Math.floor(id / 256);
  }
  return b;
}
function el(id: number, ...parts: (number[] | Uint8Array)[]): Uint8Array {
  const len = parts.reduce((a, p) => a + p.length, 0);
  const head = [...idBytes(id), ...vint(len)];
  const out = new Uint8Array(head.length + len);
  out.set(head, 0);
  let o = head.length;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}
function uint(n: number): number[] {
  const b: number[] = [];
  do {
    b.unshift(n & 255);
    n = Math.floor(n / 256);
  } while (n > 0);
  return b;
}
const f64 = (x: number) => {
  const b = new Uint8Array(8);
  new DataView(b.buffer).setFloat64(0, x);
  return b;
};
const strb = (s: string) => new TextEncoder().encode(s);

/** a WebM file from VP8/VP9 chunks */
export function webm(chunks: Chunk[], codec: "V_VP8" | "V_VP9", width: number, height: number): Blob {
  const ms = (c: Chunk) => Math.round((c.ts - (chunks[0]?.ts ?? 0)) / 1000);
  const durMs = chunks.length ? ms(chunks[chunks.length - 1]) + Math.round(1000 / 30) : 0;
  const header = el(0x1a45dfa3, el(0x4286, uint(1)), el(0x42f7, uint(1)), el(0x42f2, uint(4)), el(0x42f3, uint(8)), el(0x4282, strb("webm")), el(0x4287, uint(2)), el(0x4285, uint(2)));
  const info = el(0x1549a966, el(0x2ad7b1, uint(1000000)), el(0x4d80, strb("Electoral Abomination")), el(0x5741, strb("Electoral Abomination")), el(0x4489, f64(durMs)));
  const tracks = el(0x1654ae6b, el(0xae, el(0xd7, uint(1)), el(0x73c5, uint(1)), el(0x83, uint(1)), el(0x86, strb(codec)), el(0xe0, el(0xb0, uint(width)), el(0xba, uint(height)))));
  // clusters: a new one at each key frame (or before the 16-bit block time runs out)
  const clusters: Uint8Array[] = [];
  const cues: { t: number; pos: number }[] = [];
  let i = 0;
  while (i < chunks.length) {
    const start = ms(chunks[i]);
    const blocks: Uint8Array[] = [];
    let j = i;
    while (j < chunks.length && (j === i || (!chunks[j].key && ms(chunks[j]) - start < 30000))) {
      const c = chunks[j];
      const rel = ms(c) - start;
      blocks.push(el(0xa3, [0x81, (rel >> 8) & 255, rel & 255, c.key ? 0x80 : 0], c.data));
      j++;
    }
    clusters.push(el(0x1f43b675, el(0xe7, uint(start)), ...blocks));
    cues.push({ t: start, pos: 0 });
    i = j;
  }
  // positions are relative to the start of the segment's data
  const seek = (id: number, at: number) => el(0x4dbb, el(0x53ab, [(id >>> 24) & 255, (id >>> 16) & 255, (id >>> 8) & 255, id & 255]), el(0x53ac, [...new Array(4).fill(0), ...u32(at)]));
  const makeHead = (a: number, b: number, c: number) => el(0x114d9b74, seek(0x1549a966, a), seek(0x1654ae6b, b), seek(0x1c53bb6b, c));
  // the SeekHead has a fixed size (8-byte positions), so measure it with placeholders first
  const seekHeadLen = makeHead(0, 0, 0).length;
  let pos = seekHeadLen + info.length + tracks.length;
  clusters.forEach((c, k) => {
    cues[k].pos = pos;
    pos += c.length;
  });
  const cuesEl = el(0x1c53bb6b, ...cues.map((c) => el(0xbb, el(0xb3, uint(c.t)), el(0xb7, el(0xf7, uint(1)), el(0xf1, uint(c.pos))))));
  const cuesPos = pos;
  const seekHead = makeHead(seekHeadLen, seekHeadLen + info.length, cuesPos);
  const body = [seekHead, info, tracks, ...clusters, cuesEl];
  const segLen = body.reduce((a, b) => a + b.length, 0);
  const segHead = new Uint8Array([0x18, 0x53, 0x80, 0x67, ...vint(segLen)]);
  return new Blob([header, segHead, ...body] as BlobPart[], { type: "video/webm" });
}
