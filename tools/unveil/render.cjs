// node render.cjs <out folder>            every frame, 60 a second
// node render.cjs <out folder> 2,5,8      just these seconds
const { chromium } = require("playwright");
const http = require("http"), fs = require("fs"), path = require("path");
const [OUT, at] = process.argv.slice(2);
(async () => {
  const root = path.join(__dirname, "..");
  const server = http.createServer((q, r) => fs.readFile(path.join(root, path.normalize(q.url.split("?")[0])), (e, b) => { r.writeHead(e ? 404 : 200, { "content-type": q.url.endsWith(".js") ? "text/javascript" : "text/html" }); r.end(b); }));
  await new Promise((k) => server.listen(0, k));
  fs.mkdirSync(OUT, { recursive: true });
  const times = at ? at.split(",").map(Number) : Array.from({ length: 600 }, (_, i) => i / 60);
  const browsers = await Promise.all(Array.from({ length: at ? 1 : 4 }, () => chromium.launch({ executablePath: process.env.CHROMIUM || "/opt/pw-browsers/chromium" })));
  let next = 0;
  await Promise.all(browsers.map(async (b) => {
    const p = await b.newPage({ viewport: { width: 1920, height: 1080 } });
    p.on("pageerror", (e) => console.log("ERROR", e.message));
    await p.goto(`http://localhost:${server.address().port}/unveil/unveil.html`);
    await p.waitForFunction(() => document.title === "ready", null, { timeout: 30000 });
    while (next < times.length) {
      const i = next++;
      const url = await p.evaluate((t) => (window.film.draw(t), document.getElementById("c").toDataURL("image/jpeg", 0.96)), times[i]);
      fs.writeFileSync(path.join(OUT, `${String(i).padStart(5, "0")}.jpg`), Buffer.from(url.split(",")[1], "base64"));
    }
    await b.close();
  }));
  server.close();
})();
