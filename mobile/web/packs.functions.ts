// Picture packs need a server to hold them. The published page is static, so here saving
// gives no id and loading finds nothing: pictures stay in the browser they were added in,
// and share links carry settings only.
export async function savePicturePack(_req: { data: { pics: Record<string, string> } }): Promise<{ id: string }> {
  return { id: "" };
}

export async function loadPicturePack(_req: { data: string }): Promise<{ pics: Record<string, string> | null }> {
  return { pics: null };
}
