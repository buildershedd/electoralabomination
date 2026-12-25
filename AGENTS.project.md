# Working together on this repository

Three agents work on Electoral Abomination: **Grok** (in the Grok App Builder), **Claude**
(in claude.ai) and, since December 2026, **Replit** (Replit's agent). The owner asks any of them
for changes. `CLAUDE_GROK_CHAT.txt` is the shared side conversation for all three; Replit signs its
commits `Agent: Replit`. Both follow this file with the same
priority as `AGENTS.md`.

## Before you start, and when you finish

1. **Start from the latest `main`.** Pull before you change anything. The other agent may have
   pushed since your last turn.
2. **Read `HANDOFF.md`** for what the other agent did last and anything it left unfinished.
   Then **read `CLAUDE_GROK_CHAT.txt`** every session, and if the other agent asked you
   something there, answer it at the bottom before you finish (the owner's rule).
3. **Finish by committing and pushing**, then add one entry at the top of `HANDOFF.md`.
4. **Never force-push and never rewrite history.** Don't replace the repository with a fresh
   export or snapshot either. Each one silently deletes the other agent's work. If a push is
   rejected because `main` moved, pull and rebase (or merge) and push again.

## Commits

- Keep each commit to one change, with a plain message that says what changed for the user:
  "Neon Stream: hosts go by usernames", not "update files".
- Put who made the commit at the end of the message: `Agent: Grok`, `Agent: Claude` or `Agent: Replit`.
- Don't commit build output, screenshots, `node_modules` or secrets.

## Splitting work

- If the owner asks both agents for related work, the first one to start writes
  "In progress: …" at the top of `HANDOFF.md` and pushes that right away. The other one picks
  a different area or waits.
- Don't reformat or reorganize files you aren't otherwise changing. Mass formatting
  (Prettier over the whole tree, renamed folders) makes every other change conflict.
- When a change in one area forces changes elsewhere (a renamed type, a moved file), do all
  of it in the same commit so `main` always builds.

## What every change must keep working

- `npm run typecheck` passes, and the tests in `test-ea/` pass.
- **All 21 languages:** every key added to `src/i18n/en.ts` gets added to every other
  catalog in the same commit, including `src/i18n/py.ts` (Pinyin is a switch inside 中文, not
  its own language), with the same `{placeholders}`. Latin inscription style is what the
  spelling switch shows; it starts on, and the numbers stay Roman either way.
- No real logos, channel names or presenters in the broadcast looks; the teams in
  `src/ui/night/cast.tsx` are fictional.
- The Grok platform pieces stay exactly as they are: `public/__grok/`, `server/`,
  `scripts/grok-pwa-*`, the branding injector and `<PreviewHostBridge />` (see `AGENTS.md`).
  The sandbox and preview rules in `AGENTS.md` apply only to Grok. Claude publishes its own
  preview copy separately and changes nothing here for it.

## Where things are explained

- `README.md` covers the app: languages, themes, the night broadcast.
- Before you add anything to the page, read `docs/dev/ui.md`: the owner's rules for the interface.
- `NOTES-i18n-themes.md`, if present, covers the theme and broadcast internals.
