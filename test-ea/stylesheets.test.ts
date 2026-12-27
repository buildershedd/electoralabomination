import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("the static build (phone apps and the artifact page) carries every stylesheet the site loads", () => {
  const site = [...readFileSync("src/routes/__root.tsx", "utf8").matchAll(/from "\.\.\/([a-z-]+\.css)\?url"/g)].map((m) => m[1]);
  const list = readFileSync("mobile/build-web.mjs", "utf8").match(/^const CSS = (\[.*\]);$/m)![1];
  const carried: string[] = JSON.parse(list);
  assert.ok(site.length > 10);
  assert.deepEqual(site.filter((f) => !carried.includes(f)), []);
});
