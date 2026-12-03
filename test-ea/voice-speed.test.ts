// Faster neural voices: sentence pieces, and a worker program that parses.
import { test } from "node:test";
import assert from "node:assert/strict";
import { sentences, WORKER } from "../src/tts/neural.ts";

test("a line is made a sentence at a time, short bits joined to their neighbours", () => {
  assert.deepEqual(sentences("Ohio is in. That is a big one for the night, folks. Wow."), ["Ohio is in. That is a big one for the night, folks. Wow."]);
  const long = "Polls have now closed across the whole of the Eastern time zone. We can project that Florida goes to the challenger tonight. Stay with us.";
  const s = sentences(long);
  assert.equal(s.length, 2);
  assert.equal(s.join(" "), long);
  assert.deepEqual(sentences("No stops here"), ["No stops here"]);
});

test("the voice worker's program is valid JavaScript", () => {
  // a module worker: wrap it so its top level parses as a function body
  assert.doesNotThrow(() => new Function(WORKER));
  assert.match(WORKER, /webgpu/);
  assert.match(WORKER, /wasm/);
});
