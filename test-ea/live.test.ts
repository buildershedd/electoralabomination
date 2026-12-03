// Mystery: one result stays hidden until its night is over.
import { test } from "node:test";
import assert from "node:assert/strict";
import { hiddenFor, resultKey } from "../src/state/mystery.ts";

test("Mystery keeps one result hidden until it is revealed", () => {
  const a = resultKey({ chamber: "president", x: 1 }, 0);
  const b = resultKey({ chamber: "president", x: 1 }, 1);
  const c = resultKey({ chamber: "president", x: 2 }, 0);
  assert.notEqual(a, b, "resimulating makes a new result");
  assert.notEqual(a, c, "changing a setting makes a new result");
  assert.equal(a, resultKey({ chamber: "president", x: 1 }, 0));
  assert.equal(hiddenFor({ on: false, revealed: null }, a), false);
  assert.equal(hiddenFor({ on: true, revealed: null }, a), true);
  assert.equal(hiddenFor({ on: true, revealed: a }, a), false);
  assert.equal(hiddenFor({ on: true, revealed: a }, b), true);
});
