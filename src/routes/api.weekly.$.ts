import { createFileRoute } from "@tanstack/react-router";

/** Weekly Elections' API, under /api/weekly/. The apps call it from their own pages, so any origin may
 *  (there are no cookies to lend). */
const CORS = { "access-control-allow-origin": "*", "access-control-allow-methods": "GET, POST, OPTIONS", "access-control-allow-headers": "content-type" };
const json = (body: unknown, status = 200, cache = "no-store") =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "content-type": "application/json", "cache-control": cache } });

async function serve(request: Request, path: string): Promise<Response> {
  const lib = await import("../lib/weekly.server.ts");
  const { getSql, dbSource } = await import("../lib/db.ts");
  // A development server makes do with stand-ins (and WEEKLY_NOW, or a request's x-weekly-now, moves its
  // clock, to try the other days).
  // A built one never does: without a database and a secret (a preview deploy) there is no election.
  const local = !!import.meta.env.DEV;
  const secret = process.env.WEEKLY_SECRET?.trim() || (local ? "local-only" : "");
  if (!secret || (!local && dbSource !== "neon")) return json({ error: "off" }, 503);
  const env = { sql: await getSql(), secret, admin: process.env.WEEKLY_ADMIN?.trim() || (local ? "admin" : null), now: (local && Date.parse(request.headers.get("x-weekly-now") ?? process.env.WEEKLY_NOW ?? "")) || Date.now() };
  const url = new URL(request.url);
  if (request.method === "GET") {
    if (path === "state") {
      await lib.forget(env);
      // kept a short while at Vercel's edge: everyone sees the same thing
      return json(await lib.publicState(env), 200, "public, max-age=0, s-maxage=20, stale-while-revalidate=20");
    }
    if (path === "count") return json({ count: await lib.publicCount(env) }, 200, "public, max-age=0, s-maxage=10, stale-while-revalidate=10");
    if (path === "faces") {
      // one of the site's own pictures, read from the site itself
      const file = async (at: string) => {
        const r = await fetch(new URL(at, url.origin)).catch(() => null);
        const type = r?.headers.get("content-type") ?? "";
        return r?.ok && /^image\/(png|jpeg|webp)$/.test(type) ? `data:${type};base64,${Buffer.from(await r.arrayBuffer()).toString("base64")}` : null;
      };
      return json({ faces: await lib.faces(env, url.searchParams.get("week") ?? "", (url.searchParams.get("ids") ?? "").split(","), file) }, 200, "public, max-age=0, s-maxage=300");
    }
    if (path === "me") return json(await lib.me(env, request.headers, url.searchParams.get("device")));
    if (path === "pic") {
      const p = await lib.picture(env, url.searchParams.get("week") ?? "", url.searchParams.get("id") ?? "", url.searchParams.get("who") ?? "");
      return p ? new Response(new Uint8Array(p.bytes), { headers: { ...CORS, "content-type": p.type, "x-content-type-options": "nosniff", "cache-control": "public, max-age=300" } }) : json({ error: "none" }, 404);
    }
  } else if (request.method === "POST") {
    const text = await request.text();
    // (an announcement carries its picture)
    if (text.length > (path === "register" ? 250_000 : 4000)) return json({ error: "bad" }, 413);
    let body: Record<string, unknown>;
    try {
      body = JSON.parse(text) as Record<string, unknown>;
    } catch {
      return json({ error: "bad" }, 400);
    }
    if (!body || typeof body !== "object") return json({ error: "bad" }, 400);
    if (path === "vote") {
      const r = await lib.vote(env, request.headers, body);
      return json(r, r.ok ? 200 : 409);
    }
    if (path === "register") {
      const r = await lib.register(env, request.headers, body);
      return json(r, r.ok ? 200 : 409);
    }
    if (path === "report") return json({ ok: await lib.report(env, request.headers, body.device, body.id) });
    if (path === "admin") {
      const list = await lib.admin(env, request.headers, body);
      return list ? json({ candidates: list }) : json({ error: "password" }, 403);
    }
  }
  return json({ error: "none" }, 404);
}

export const Route = createFileRoute("/api/weekly/$")({
  server: {
    handlers: {
      GET: ({ request, params }) => serve(request, params._splat ?? ""),
      POST: ({ request, params }) => serve(request, params._splat ?? ""),
      OPTIONS: () => new Response(null, { status: 204, headers: CORS }),
    },
  },
});
