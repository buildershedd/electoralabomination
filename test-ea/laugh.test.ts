import { test } from "node:test";
import assert from "node:assert/strict";
import { laughFor } from "../src/ui/night/laugh.ts";

test("the stream laughs when a call goes its way, and only chuckles at an upset against it", () => {
  assert.equal(laughFor("win", true), "cackle");
  assert.equal(laughFor("landslide", true), "cackle");
  assert.equal(laughFor("win", false), null);
  assert.equal(laughFor("mega", true), "laugh");
  assert.equal(laughFor("shock", true), "laugh");
  assert.equal(laughFor("shock", false), "chuckle");
  assert.equal(laughFor("safe", true), null);
  assert.equal(laughFor("first", true), null);
  assert.equal(laughFor("batch", true), null);
  assert.equal(laughFor("safe", false), null);
  assert.equal(laughFor("nomajority", true), null);
  assert.equal(laughFor("countdown", true), null);
});
