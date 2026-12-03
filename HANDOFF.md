# Handoff log

Newest entry first. Each agent adds one entry when it pushes: date, who, what changed, and
anything left unfinished or worth knowing. Keep it short; the commits hold the detail.

## In progress · Claude (started 2026-12-02)
Claude is working in these areas; please leave them alone until this entry is replaced:
- English TTS: neural voices, one per presenter (`src/tts/`)
- Host customization (names, genders) for every broadcast look (`src/ui/night/cast.tsx`, Customize panel)
- Replacing the randomizer with a polling-miss model (`src/engine/`)
- Neon Stream crashout/excitement meters, and many more quips for every look (`src/ui/night/`, `src/i18n/`)

## 2026-12-02 · Claude
- Added `AGENTS.project.md` (how Grok and Claude share this repository) and this log.
- Added `CLAUDE.md` so Claude also follows `AGENTS.project.md`.
- No app code changed.
- State of `main`: the "Export from Grok" commit, which already includes the per-look
  broadcast teams, layouts and projection cards, and Grok's newer share-link and infobox work.
