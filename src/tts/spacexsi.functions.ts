// The website's live count, read aloud by SpaceXSI. The key stays on the server.
import { createServerFn } from "@tanstack/react-start";

const MAX = 320;
const LANGS = new Set(["en", "es", "de", "fr", "it", "ru", "he", "ko", "ja", "zh", "pt", "nl", "ar", "hi", "tr", "id", "bn"]);

export const speakLiveLine = createServerFn({ method: "POST" })
  .validator((data: unknown) => {
    const rec = data && typeof data === "object" ? (data as { text?: unknown; language?: unknown }) : {};
    const text = typeof rec.text === "string" ? rec.text.trim().slice(0, MAX) : "";
    const language = typeof rec.language === "string" && LANGS.has(rec.language) ? rec.language : "en";
    return { text, language };
  })
  .handler(async ({ data }) => {
    if (!data.text) return { ok: false as const };
    const apiKey = process.env.XAI_API_KEY;
    if (!apiKey) return { ok: false as const };
    const res = await fetch("https://api.x.ai/v1/tts", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({ text: data.text, voice_id: "eve", language: data.language }),
    });
    if (!res.ok) return { ok: false as const };
    const bytes = new Uint8Array(await res.arrayBuffer());
    if (!bytes.length) return { ok: false as const };
    const { Buffer } = await import("node:buffer");
    return { ok: true as const, audio: Buffer.from(bytes).toString("base64"), type: res.headers.get("content-type") ?? "audio/mpeg" };
  });
