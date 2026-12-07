# Not for Vercel

Put files here that the site does not need: raw census downloads, scratch data, notes.
`.vercelignore` lists this folder, so a publish does not upload it. The published
site and the Vercel build cannot see these files. Do not import them from `src/`.

The native apps are left where they are and ignored the same way, so a publish
does not upload them either:

- `desktop/` — Electron app and AppImage builds
- `mobile/` — Android project, Gradle caches, and the Capacitor web bundle
- `mac/` — Swift app and its generated bundle
- `tty/` — the terminal program
- `tools/` and `test-ea/` — data prep and tests

This folder is still in git. Don't put secrets in it.
