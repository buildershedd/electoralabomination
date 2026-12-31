// One web request for Weekly Elections, run by host.js (Node 13: no newer syntax).
//   node fetch.js <url> <out>   POSTs <out>.body if it isn't empty; the answer is written to <out>
"use strict";
const fs = require("fs");
const https = require("https");

const [url, out] = process.argv.slice(2);
function finish(text) {
  fs.writeFileSync(out + ".part", text);
  fs.renameSync(out + ".part", out);
  try { fs.unlinkSync(out + ".body"); } catch (e) { /* gone */ }
  process.exit(0);
}
if (!/^https:\/\/electoralabomination\.vercel\.app\//.test(url)) finish("");
let body = "";
try { body = fs.readFileSync(out + ".body", "utf8"); } catch (e) { /* a GET */ }
const req = https.request(url, { method: body ? "POST" : "GET", headers: body ? { "content-type": "application/json", "content-length": Buffer.byteLength(body) } : {} }, (res) => {
  const chunks = [];
  res.on("data", (c) => chunks.push(c));
  res.on("end", () => finish(Buffer.concat(chunks).toString("utf8")));
});
req.on("error", () => finish(""));
req.setTimeout(30000, () => req.abort());
req.end(body || undefined);
