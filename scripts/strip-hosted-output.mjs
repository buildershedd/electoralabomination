// Vite copies all of public/ into the Vercel static output. The map folders are
// served from GitHub Pages (VITE_DATA_BASE); m/ is the raw plans the site never
// fetches. .vercelignore keeps them out of a source upload, but a build that
// can see them on disk (this checkout, or a git deploy) still copies them, and
// that output is hundreds of megabytes. Publish then refuses it.
import { rmSync } from "node:fs";
import { join } from "node:path";

const hosted = ["m", "mb", "g", "p", "xd", "h", "w"];
for (const root of [".vercel/output/static", ".output/public"]) {
  for (const name of hosted) rmSync(join(root, name), { recursive: true, force: true });
}
