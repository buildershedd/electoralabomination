// Runs the engine (core.js, the bridge the Mac and Linux apps use) for the Windows window, over its stdin and
// stdout: a line in is [name, ...args], a line out is [result] or [null, error]. Node 13.14, which runs on Windows 7.
"use strict";
const fs = require("fs");
const path = require("path");
const zlib = require("zlib");

const data = path.join(__dirname, "data");
const store = path.join(process.env.APPDATA || process.env.HOME || ".", "Electoral Abomination");
try { fs.mkdirSync(store, { recursive: true }); } catch (e) { /* it's there */ }
const file = (folder, name) => (name.includes("..") ? null : path.join(folder, name));
const read = (f) => { try { return f && fs.readFileSync(f, "utf8"); } catch (e) { return null; } };
const kept = (key) => path.join(store, key.replace(/[^A-Za-z0-9_-]/g, "_"));
global.__native = {
  read: (p) => read(file(data, p)),
  get: (k) => read(kept(k)),
  set: (k, v) => { try { v === null ? fs.unlinkSync(kept(k)) : fs.writeFileSync(kept(k), v); } catch (e) { /* not there */ } },
  log: () => {},
  // Weekly Elections' web requests. This process waits on stdin and runs no events, so each request is made
  // by a Node of its own (fetch.js), which leaves the answer in a file.
  fetch: (url, body) => {
    const id = String(++fetches);
    const out = path.join(store, "fetch-" + id);
    try {
      try { fs.unlinkSync(out); } catch (e) { /* not there */ }
      fs.writeFileSync(out + ".body", body);
      require("child_process").spawn(process.execPath, [path.join(__dirname, "fetch.js"), url, out], { stdio: "ignore", windowsHide: true }).on("error", () => {});
    } catch (e) { return ""; }
    return id;
  },
  fetched: (id) => {
    const out = path.join(store, "fetch-" + Number(id));
    const text = read(out);
    if (text !== null) try { fs.unlinkSync(out); } catch (e) { /* gone */ }
    return text;
  },
};
let fetches = 0;
// stdout is the protocol's, and nothing here ever waits on a timer
const quiet = () => {};
global.console = { log: quiet, warn: quiet, error: quiet, info: quiet, debug: quiet };
global.setTimeout = () => 0;
global.clearTimeout = quiet;
require("./core.js");

function send(value) {
  const bytes = Buffer.from(JSON.stringify(value) + "\n");
  for (let at = 0; at < bytes.length; ) {
    try { at += fs.writeSync(1, bytes, at); } catch (e) { if (e.code !== "EAGAIN") throw e; }
  }
}
const scenario = path.join(store, "scenario.json");
const mark = path.join(store, "intro-seen");
let used = false;
function call(line) {
  try {
    const [name, ...args] = JSON.parse(line);
    if (name === "init") {
      // anything kept from before, read before this run keeps anything of its own
      try { used = fs.readdirSync(store).some((f) => f !== "intro-seen"); } catch (e) { /* none */ }
      EA.initNative(args[0]);
      const saved = read(scenario);
      if (saved) EA.loadScenario(saved);
      return send([""]);
    }
    // the intro film: 0 not due, 1 a first start, 2 the first since an update
    if (name === "introDue") return send([read(mark) === JSON.parse(EA.intro()).version ? "0" : used ? "2" : "1"]);
    if (name === "introSeen") {
      fs.writeFileSync(mark, JSON.parse(EA.intro()).version);
      return send([""]);
    }
    // .elabs files (src/state/elabs.ts): the header and the compression here, the rest in core.js
    if (name === "openFile") {
      let why = "file.broken";
      try {
        const file = fs.readFileSync(args[0]);
        if (file.length < 7 || file.slice(0, 5).toString("latin1") !== "ELABS") why = "file.notElabs";
        else if (file[5] > 1) why = "file.newer";
        else why = EA.openElabs((file[6] & 1 ? zlib.inflateRawSync(file.slice(7)) : file.slice(7)).toString("base64"));
      } catch (e) { /* damaged, or gone */ }
      if (!why) fs.writeFileSync(scenario, EA.scenario());
      return send([why]);
    }
    if (name === "saveFile") {
      try {
        const head = Buffer.from(EA.elabsHead());
        const length = Buffer.alloc(4);
        length.writeUInt32LE(head.length, 0);
        fs.writeFileSync(args[0], Buffer.concat([Buffer.from("ELABS\u0001\u0001", "latin1"), zlib.deflateRawSync(Buffer.concat([length, head]))]));
        return send([""]);
      } catch (e) { return send(["file.saveFail"]); }
    }
    if (name === "save") {
      fs.writeFileSync(scenario, EA.scenario());
      return send([""]);
    }
    const r = EA[name](...args);
    send([r === undefined || r === null ? "" : r]);
  } catch (e) {
    send([null, String((e && e.message) || e)]);
  }
}
const chunk = Buffer.alloc(65536);
let waiting = [];
for (;;) {
  let n;
  try { n = fs.readSync(0, chunk, 0, chunk.length, null); } catch (e) {
    if (e.code === "EAGAIN") continue;
    break; // the window has gone
  }
  if (!n) break;
  let from = 0;
  for (let i = 0; i < n; i++) {
    if (chunk[i] !== 10) continue;
    waiting.push(Buffer.from(chunk.slice(from, i)));
    call(Buffer.concat(waiting).toString("utf8"));
    waiting = [];
    from = i + 1;
  }
  if (from < n) waiting.push(Buffer.from(chunk.slice(from, n)));
}
