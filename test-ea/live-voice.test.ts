import { test } from "node:test";
import assert from "node:assert/strict";
import { liveLineSpoken } from "../src/ui/live/live.ts";

test("live mode reads calls and closings, and skips the flood of batches at high speed", () => {
  assert.equal(liveLineSpoken("call", 1), true);
  assert.equal(liveLineSpoken("close", 30), true);
  assert.equal(liveLineSpoken("call", 60), false);
  assert.equal(liveLineSpoken("batch", 1), true);
  assert.equal(liveLineSpoken("batch", 2), true);
  assert.equal(liveLineSpoken("batch", 5), false);
});
