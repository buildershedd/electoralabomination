// The canvas broadcast: what is on screen is a pure function of the minute, the pre-render timeline
// covers the whole night (holding for each line read aloud), and the video containers are well formed.
import { test } from "node:test";
import { resolveLook } from "../src/ui/night/looks.ts";
import assert from "node:assert/strict";
import { ENTITIES, BUILTIN_PARTIES } from "../src/data/base.ts";
import { Simulator } from "../src/engine/simulate.ts";
import { DEFAULT_SETTINGS } from "../src/engine/defaults.ts";
import { buildNight, NIGHT_END, type Contest } from "../src/engine/night.ts";
import type { Settings } from "../src/engine/types.ts";
import { buildScript, events } from "../src/ui/nightScript.ts";
import { planAt, type Scene } from "../src/ui/night/plan.ts";
import { mp4, webm, type Chunk } from "../src/ui/night/cv/mux.ts";
import { apply, chain, project, RX, RY, T } from "../src/ui/night/cv/three.ts";

const sim = new Simulator(ENTITIES, BUILTIN_PARTIES);
const pres: Settings = { ...DEFAULT_SETTINGS, chamber: "president", system: "wta" };
const run = sim.run(pres);
const night = buildNight({ run, settings: pres, entities: ENTITIES, seed: 3, miss: 2.5 });
const names = { screen: (j: number) => run.parties[j].name, spoken: (j: number) => run.parties[j].name };
const placeName = (c: Contest) => c.place;
const script = buildScript(night, { place: placeName, who: names.spoken, anchor: "Marion", clock: (t) => `${t}`, pct: (f) => `${f}`, pts: (f) => `${f}`, list: (xs) => xs.join(", "), prior: () => -1 });
const scene: Scene = { night, script, marks: events(script), names, placeName, flipped: () => false, settings: pres, counties: new Map(), clockText: (t) => `${t}`, stamp: (t) => `${t}`, title: "United States", accent: "#ffd23f", wall: "#08112e", look: resolveLook("studio", "#ffd23f", "#08112e") };

test("the plan for a minute is the same every time, and the night is projected by the end", () => {
  for (const m of [0, 60, 61, 150, 300, NIGHT_END]) assert.deepEqual(JSON.stringify(planAt(scene, m)), JSON.stringify(planAt(scene, m)));
  const end = planAt(scene, NIGHT_END);
  assert.equal(end.now.won, night.winner >= 0);
  // the camera only uses the four shots, and a projection card shows the floor first
  for (let m = 0; m <= NIGHT_END; m += 7) assert.ok(["wall", "floor", "desk", "wide"].includes(planAt(scene, m).shot));
  const card = script.cards[0];
  if (card) assert.equal(planAt(scene, card.start).shot === "floor" || planAt(scene, card.start).shot === "wide", true);
});

test("the 3D helpers match CSS: rotateX(90deg) lays a box flat, and nearer points look bigger", () => {
  const flat = chain(T(0, 100, -500), RX(90));
  const far = apply(flat, 0, -50);
  const near = apply(flat, 0, 50);
  assert.ok(far[2] < near[2], "the top edge goes away from the viewer");
  assert.ok(Math.abs(far[1] - 100) < 1e-9 && Math.abs(near[1] - 100) < 1e-9);
  const v = { d: 1300, cx: 960, cy: 540 };
  const a = project(v, apply(RY(0), 100, 0, 0))!, b = project(v, apply(RY(0), 100, 0, 300))!;
  assert.ok(b[0] - 960 > a[0] - 960);
  assert.equal(project(v, [0, 0, 1290]), null, "behind the viewer is not drawn");
});

const chunks: Chunk[] = [0, 1, 2, 3].map((i) => ({ data: new Uint8Array([0, 0, 0, 4, i, i, i, i]), key: i % 2 === 0, ts: i * 33333 }));

test("an MP4 is ftyp, mdat and moov, with sizes that add up", async () => {
  const blob = mp4(chunks, new Uint8Array([1, 66, 0, 31, 255, 225, 0, 0]), 1280, 720, 30);
  const buf = new Uint8Array(await blob.arrayBuffer());
  const dv = new DataView(buf.buffer);
  const types: string[] = [];
  let o = 0;
  while (o < buf.length) {
    const size = dv.getUint32(o);
    types.push(String.fromCharCode(...buf.slice(o + 4, o + 8)));
    assert.ok(size >= 8);
    o += size;
  }
  assert.equal(o, buf.length);
  assert.deepEqual(types, ["ftyp", "mdat", "moov"]);
  // the chunk offset points at the first frame
  const s = new TextDecoder("latin1").decode(buf);
  const stco = s.indexOf("stco");
  assert.equal(dv.getUint32(stco + 12), 32 + 8);
  assert.deepEqual([...buf.slice(40, 48)], [0, 0, 0, 4, 0, 0, 0, 0]);
});

test("a WebM starts with an EBML header and its segment size covers the rest", async () => {
  const blob = webm(chunks, "V_VP8", 960, 540);
  const buf = new Uint8Array(await blob.arrayBuffer());
  assert.deepEqual([...buf.slice(0, 4)], [0x1a, 0x45, 0xdf, 0xa3]);
  const headLen = 4 + 8 + Number(new DataView(buf.buffer).getBigUint64(4) & 0x00ffffffffffffffn);
  assert.deepEqual([...buf.slice(headLen, headLen + 4)], [0x18, 0x53, 0x80, 0x67]);
  const seg = Number(new DataView(buf.buffer).getBigUint64(headLen + 4) & 0x00ffffffffffffffn);
  assert.equal(headLen + 12 + seg, buf.length);
  // two key frames: two clusters
  const s = new TextDecoder("latin1").decode(buf);
  assert.equal(s.split("\x1f\x43\xb6\x75").length - 1, 2);
});

