# File formats

[Documentation home](../README.md)

## Share codes

`src/state/share.ts`. The share code is the part of the address after `#`.

1. `packSettings(settings)` keeps only what differs from the defaults, under short keys. A party
   template, decade or past election implies its own slate, so only changes to it are stored.
   Hand-drawn district plans (one character per precinct) are run-length packed: `A.37.` is 37 A's.
2. The object is written as JSON, encoded as UTF-8 and then in base32 (`toB32`, alphabet `a–z2–7`),
   and prefixed `c-`. Old `s-` codes still open.
3. If pictures were uploaded, `-p-` and the picture pack's id follow (older links used `~p~`).

`unpackSettings` reverses it, filling defaults and expanding templates, tickets and plans.
`state/store.ts` keeps the hash in step with the settings (debounced), so the address is always
shareable.

## `.elabs` scenario files

`src/state/elabs.ts` (and `mac/ElectoralAbomination/Elabs.swift` for the Mac app):

| Bytes | Content |
|---|---|
| 5 | `ELABS` |
| 1 | version (1) |
| 1 | flags: bit 0 = the rest is raw DEFLATE |
| … | the body (deflated if the flag is set) |

The body is a 4-byte little-endian length, that many bytes of JSON, then the pictures as raw bytes one
after another. The JSON is:

```json
{
  "app": "electoral-abomination",
  "v": 1,
  "saved": "2026-12-10T06:00:00.000Z",
  "s": { "…": "the same compact settings object a share code encodes" },
  "p": { "<picture key>": ["image/webp", 0, 18342] },
  "n": { "…": "election night: look, presenter edits, night number, polling miss (when changed)" }
}
```

`p` and `n` are left out when empty. Each picture is `[mime type, offset, length]` into the tail, so a picture costs its file size rather
than base64's four thirds. The file's MIME type is `application/x-electoral-abomination`.
`ui/scenarioFile.ts` saves (a download in the browser, `Documents/` or the share sheet on Android) and
opens (a file picker, or a file dropped on the page).

## `.elabstyle` theme files

See [elabstyle.md](../elabstyle.md).

## Premade plans

`engine/premade.ts`: a compact binary per plan (district index per precinct unit), packed per House
setting into `mb/<group>.json` by `tools/bundle-plans.ts`; repeats across bundles are `@<group>`
pointers (`tools/dedupe-bundles.ts`).

## Opening part of a file

`src/state/parts.ts` gives every setting to one part (the compiler refuses one that has none), plus pictures and election
night. Where a file differs from the scenario on screen in more than one part, the app asks which to take
(`src/ui/OpenParts.tsx`). All of them opens the file whole. Local changes bring their map and starting election with
them; candidates and pictures of parties you don't have stay behind. Undo puts back the pictures and night setup too.

Natively, `EA.openElabs(body, "parties,candidates")` does the same, and the terminal app takes `--only parties,candidates`.
The native windows still open a file whole.
