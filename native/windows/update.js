// The native Windows app's updater, run by src/update.cpp in a Node of its own (Node 13: no newer syntax).
//   node update.js latest              the latest release, as GitHub's API tells it
//   node update.js get <url> <folder>  download a release zip and unpack it into <folder>\new,
//                                      printing "NN" as it goes and "ok" at the end
"use strict";
const fs = require("fs");
const path = require("path");
const https = require("https");
const zlib = require("zlib");

const LATEST = "https://api.github.com/repos/buildershedd/electoralabomination/releases/latest";
const HOSTS = /^https:\/\/(api\.github\.com|github\.com|objects\.githubusercontent\.com|release-assets\.githubusercontent\.com)\//;

function open(url, hops, done) {
  if (!HOSTS.test(url) || hops > 5) return done(new Error("bad address"));
  const req = https.get(url, { headers: { "User-Agent": "elabs-update", Accept: "application/vnd.github+json" } }, (res) => {
    if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
      res.resume();
      return open(res.headers.location, hops + 1, done);
    }
    if (res.statusCode !== 200) return done(new Error("HTTP " + res.statusCode));
    done(null, res);
  });
  req.on("error", done);
  req.setTimeout(60000, () => req.abort());
}

/** every file of a zip (stored or deflated, no zip64: a release is well under 4 GB) into `to` */
function unzip(file, to) {
  const b = fs.readFileSync(file);
  let e = b.length - 22;
  while (e >= 0 && b.readUInt32LE(e) !== 0x06054b50) e--;
  if (e < 0) throw new Error("not a zip");
  let at = b.readUInt32LE(e + 16);
  for (let n = b.readUInt16LE(e + 10); n > 0; n--) {
    if (b.readUInt32LE(at) !== 0x02014b50) throw new Error("broken zip");
    const method = b.readUInt16LE(at + 10);
    const size = b.readUInt32LE(at + 20);
    const len = b.readUInt16LE(at + 28);
    const local = b.readUInt32LE(at + 42);
    const name = b.toString("utf8", at + 46, at + 46 + len);
    at += 46 + len + b.readUInt16LE(at + 30) + b.readUInt16LE(at + 32);
    if (/(^|[\\/])\.\.([\\/]|$)|^[\\/]|:/.test(name)) throw new Error("bad name in zip");
    if (name.endsWith("/")) continue;
    const start = local + 30 + b.readUInt16LE(local + 26) + b.readUInt16LE(local + 28);
    const data = b.slice(start, start + size);
    const out = path.join(to, name);
    fs.mkdirSync(path.dirname(out), { recursive: true });
    fs.writeFileSync(out, method === 8 ? zlib.inflateRawSync(data) : data);
  }
}

function fail(e) {
  process.stderr.write(String((e && e.message) || e) + "\n");
  process.exit(1);
}

const what = process.argv[2];
if (what === "latest") {
  open(LATEST, 0, (err, res) => (err ? fail(err) : res.pipe(process.stdout)));
} else if (what === "get") {
  const url = process.argv[3];
  const folder = process.argv[4];
  const zip = path.join(folder, "update.zip");
  open(url, 0, (err, res) => {
    if (err) return fail(err);
    const total = Number(res.headers["content-length"]) || 0;
    let got = 0;
    let last = -1;
    const out = fs.createWriteStream(zip);
    res.on("data", (d) => {
      got += d.length;
      const pct = total ? Math.min(99, Math.floor((got / total) * 100)) : 0;
      if (pct !== last) process.stdout.write((last = pct) + "\n");
    });
    res.on("error", fail);
    out.on("error", fail);
    out.on("finish", () => {
      if (total && got !== total) return fail("cut short");
      try {
        unzip(zip, path.join(folder, "new"));
        fs.unlinkSync(zip);
      } catch (e) {
        return fail(e);
      }
      process.stdout.write("ok\n");
    });
    res.pipe(out);
  });
} else fail("latest | get <url> <folder>");
