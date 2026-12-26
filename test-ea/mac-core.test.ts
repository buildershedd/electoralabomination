// The native Mac app's engine shares the web app's files, and the type check doesn't cover it: everything it
// imports from them has to be there still.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";

const dir = new URL("../mac/core/", import.meta.url).pathname;
test("what mac/core imports from the app exists", () => {
  let seen = 0;
  for (const file of readdirSync(dir).filter((f) => f.endsWith(".ts"))) {
    const text = readFileSync(path.join(dir, file), "utf8");
    for (const [, names, from] of text.matchAll(/import\s+(?:type\s+)?\{([^}]+)\}\s+from\s+"(\.[^"]+\.tsx?)"/g)) {
      const target = path.resolve(dir, from);
      assert.ok(existsSync(target), `${file}: ${from}`);
      const src = readFileSync(target, "utf8");
      for (const raw of names.split(",")) {
        const name = raw.trim().replace(/^type\s+/, "").split(/\s+as\s+/)[0];
        if (!name) continue;
        seen++;
        const own = new RegExp(`export\\s+(?:declare\\s+)?(?:async\\s+)?(?:const|let|function\\*?|class|interface|type|enum)\\s+${name}\\b`);
        const passed = new RegExp(`export\\s+(?:type\\s+)?\\{[^}]*\\b${name}\\b[^}]*\\}`);
        assert.ok(own.test(src) || passed.test(src), `${file} imports ${name}, which ${from} doesn't export`);
      }
    }
  }
  assert.ok(seen > 50, String(seen));
});
