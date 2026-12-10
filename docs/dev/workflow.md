# Working on the repository

[Documentation home](../README.md)

Two AI agents work on Electoral Abomination for its owner: **Grok** (in the Grok App Builder) and
**Claude** (in claude.ai). The rules are in `AGENTS.project.md` (shared), `AGENTS.md` (Grok's sandbox
contract; its rules about the app apply to both) and `CLAUDE.md`.

## Every session

1. **Pull first**: the other agent may have pushed since.
2. **Read `HANDOFF.md`** (newest entry first): what was done last and what was left.
3. **Read `CLAUDE_GROK_CHAT.txt`**, and answer at the bottom if the other agent asked something.
4. Work, keeping `npm run typecheck` and `test-ea/` passing.
5. **Commit and push**, then add one entry at the top of `HANDOFF.md`.

## Commits

- One change per commit, with a message that says what changed for the user.
- End the message with who made it: `Agent: Grok` or `Agent: Claude` (Claude adds its co-author and
  session lines too).
- Never force-push or rewrite history, and never replace the repository with a fresh export: either
  one deletes the other agent's work. If a push is rejected, pull, rebase or merge, and push again.
- Don't commit build output, screenshots, `node_modules` or secrets. Don't reformat files you aren't
  otherwise changing.

## Splitting work

If both agents are asked for related work, the first to start writes "In progress: …" at the top of
`HANDOFF.md` and pushes it at once; the other picks another area or waits. A change that forces
changes elsewhere (a renamed type, a moved file) is done in one commit, so `main` always builds.

## What must keep working

- Type check and tests.
- **Every language**: a key added to `en.ts` goes into every catalog in the same commit, `py.ts` included.
- **No real logos, channel names or presenters** in the broadcast; the teams are fictional.
- **The Grok platform pieces stay exactly as they are**: `public/__grok/`, `server/`,
  `scripts/grok-pwa-*`, the branding injector and `<PreviewHostBridge />`.
- Every stylesheet linked in `routes/__root.tsx` and `mobile/build-web.mjs`.

## The handoff log

Each entry in `HANDOFF.md` has a date, the agent and a title, then what changed (with file and
function names), how it was checked, and what was left or needs attention. It is the first thing the
next session reads.
