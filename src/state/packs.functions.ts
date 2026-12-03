// Picture packs live in the database. A share link carries only the id; opening it fetches the images.
import { createServerFn } from "@tanstack/react-start";

const MAX = 1_800_000;
const KEY = /^[a-zA-Z0-9:_-]{1,48}$/;
const DATA = /^data:image\/(png|jpeg|webp);base64,[a-zA-Z0-9+/=]+$/;

function clean(raw: unknown): Record<string, string> {
  if (!raw || typeof raw !== "object") return {};
  const out: Record<string, string> = {};
  let size = 0;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (!KEY.test(k) || typeof v !== "string" || !DATA.test(v)) continue;
    size += v.length;
    if (size > MAX || Object.keys(out).length >= 48) break;
    out[k] = v;
  }
  return out;
}

export const savePicturePack = createServerFn({ method: "POST" })
  .validator((data: unknown) => clean(data && typeof data === "object" && "pics" in data ? (data as { pics: unknown }).pics : null))
  .handler(async ({ data }) => {
    const keys = Object.keys(data);
    if (!keys.length) return { id: "" };
    const body = JSON.stringify(data);
    const { createHash } = await import("node:crypto");
    // Lower-case base32, no padding: the share hash only keeps letters, digits and hyphens.
    const B32 = "abcdefghijklmnopqrstuvwxyz234567";
    const bytes = createHash("sha256").update(body).digest();
    let bits = 0;
    let val = 0;
    let id = "";
    for (const b of bytes) {
      val = (val << 8) | b;
      bits += 8;
      while (bits >= 5 && id.length < 16) {
        id += B32[(val >>> (bits - 5)) & 31];
        bits -= 5;
      }
    }
    const { getSql } = await import("../lib/db.ts");
    const sql = await getSql();
    await sql`insert into picture_packs (id, body) values (${id}, ${body}) on conflict (id) do nothing`;
    return { id };
  });

export const loadPicturePack = createServerFn({ method: "GET" })
  .validator((id: unknown) => {
    if (typeof id !== "string" || !/^[A-Za-z0-9_-]{8,32}$/.test(id)) return "";
    return id;
  })
  .handler(async ({ data }) => {
    if (!data) return { pics: null as Record<string, string> | null };
    const { getSql } = await import("../lib/db.ts");
    const sql = await getSql();
    const rows = await sql<{ body: string }>`select body from picture_packs where id = ${data}`;
    if (!rows[0]) return { pics: null as Record<string, string> | null };
    try {
      return { pics: clean(JSON.parse(rows[0].body)) };
    } catch {
      return { pics: null as Record<string, string> | null };
    }
  });
