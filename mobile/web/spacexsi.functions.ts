// The website's live voice needs a server and a key. The apps keep their own voices.
export async function speakLiveLine(_req: { data: { text: string; language: string } }): Promise<{ ok: false }> {
  return { ok: false };
}
