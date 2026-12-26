// The "Make your own" list (PlaceList.tsx) names a country that is more than one place; one it has no name for would
// show only its first state.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ENTITIES } from "../src/data/base.ts";
import { isoOf } from "../src/data/regions.ts";

test("every country of several places has a name in the place list", () => {
  const src = readFileSync(new URL("../src/ui/PlaceList.tsx", import.meta.url), "utf8");
  const named = new Set([...src.matchAll(/\b([A-Z]{3}): "/g)].map((m) => m[1]));
  const n = new Map<string, number>();
  for (const e of ENTITIES) if (e.kind === "state" || e.kind === "expanded") n.set(isoOf(e.id), (n.get(isoOf(e.id)) ?? 0) + 1);
  const split = [...n].filter(([, k]) => k > 1).map(([iso]) => iso);
  assert.ok(split.length > 20);
  assert.deepEqual(split.filter((iso) => !named.has(iso)), []);
});
