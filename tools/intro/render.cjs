// Renders the trailer (or the rename film) from stage.js to numbered JPEGs, in several browsers at once.
//   node render.cjs <footage folder> <out folder> trailer|rename [plain] [workers]   every frame, 60 a second
//   ... from 0 to 23.3                                                                a part of it
//   node render.cjs <footage folder> <out folder> trailer|rename at 1.5,3,7.2         just these seconds
// Set CHROMIUM to use an installed browser. "plain" leaves the captions out: the app lays its own over the film, in its own language.
const { chromium } = require("playwright");
const http = require("http"), fs = require("fs"), path = require("path");
const [F, OUT, film, ...rest] = process.argv.slice(2);
const only = rest[0] === "at" ? rest[1].split(",").map(Number) : null;
const plain = rest.includes("plain"), workers = Number(rest.find((x, i) => /^\d$/.test(x) && !["from", "to"].includes(rest[i - 1]))) || 4;
const part = (w, d) => (rest.includes(w) ? Math.round(60 * Number(rest[rest.indexOf(w) + 1])) : d);
const types = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".jpg": "image/jpeg", ".woff2": "font/woff2" };
(async () => {
  const count = Object.fromEntries(fs.readdirSync(F).filter((d) => fs.statSync(path.join(F, d)).isDirectory()).map((d) => [d, fs.readdirSync(path.join(F, d)).length]));
  const server = http.createServer((q, r) => {
    const u = decodeURIComponent(q.url.split("?")[0]);
    if (u === "/count.json") return void r.end(JSON.stringify(count));
    const f = u.startsWith("/f/") ? path.join(F, u.slice(3)) : u === "/oswald.woff2" ? path.join(__dirname, "../../public/fonts/Oswald.woff2") : path.join(__dirname, path.basename(u));
    fs.readFile(f, (e, b) => { r.writeHead(e ? 404 : 200, { "content-type": types[path.extname(f)] || "text/plain", "cache-control": "max-age=9999" }); r.end(b); });
  });
  await new Promise((k) => server.listen(0, k));
  fs.mkdirSync(OUT, { recursive: true });
  const browsers = await Promise.all(Array.from({ length: only ? Math.min(3, only.length) : workers }, () => chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {})));
  const next = { i: part("from", 0) };
  let total = Infinity;
  await Promise.all(browsers.map(async (b) => {
    const p = await b.newPage({ viewport: { width: 1920, height: 1080 } });
    p.on("pageerror", (e) => console.log("ERROR", e.message));
    await p.goto(`http://localhost:${server.address().port}/stage.html`);
    await p.waitForFunction(() => document.title === "ready");
    total = only ? only.length : Math.round(60 * (await p.evaluate((f) => (f === "rename" ? window.film.RENAME : window.film.LENGTH), film)));
    total = Math.min(total, part("to", total));
    // a run of frames each, so a browser keeps its pictures from one frame to the next
    while (next.i < total) {
      const from = next.i, to = Math.min(total, from + (only ? 1 : 24));
      next.i = to;
      for (let i = from; i < to; i++) {
        const out = path.join(OUT, only ? `t${only[i].toFixed(2).padStart(5, "0")}.jpg` : `${String(i).padStart(5, "0")}.jpg`);
        await p.evaluate(([f, t, w]) => (f === "rename" ? window.film.rename(t) : window.film.draw(t, w)), [film, only ? only[i] : i / 60, !plain]);
        await p.screenshot({ path: out, type: "jpeg", quality: 96, timeout: 60000 });
      }
    }
    await b.close();
  }));
  server.close();
})();
