// node render.cjs <unveil|minute> <out folder>            every frame, 60 a second
// node render.cjs <unveil|minute> <out folder> 2,5,8      just these seconds
// It keeps the frames a folder already has: empty the folder after changing the film.
const { chromium } = require("playwright");
const http = require("http"), fs = require("fs"), path = require("path");
const [film, OUT, at] = process.argv.slice(2);
(async () => {
  const root = path.join(__dirname, "..");
  const server = http.createServer((q, r) => fs.readFile(q.url.startsWith("/three/") ? path.join(root, "../node_modules/three/build", path.basename(q.url)) : path.join(root, path.normalize(q.url.split("?")[0])), (e, b) => { r.writeHead(e ? 404 : 200, { "content-type": q.url.endsWith(".js") ? "text/javascript" : "text/html" }); r.end(b); }));
  await new Promise((k) => server.listen(0, k));
  fs.mkdirSync(OUT, { recursive: true });
  const times = at ? at.split(",").map(Number) : Array.from({ length: film === "minute" ? 3600 : 600 }, (_, i) => i / 60);
  const browsers = await Promise.all(Array.from({ length: at ? 1 : 4 }, () => chromium.launch({ executablePath: process.env.CHROMIUM || "/opt/pw-browsers/chromium", args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] })));
  let next = 0;
  await Promise.all(browsers.map(async (b) => {
    const p = await b.newPage({ viewport: { width: 1920, height: 1080 } });
    p.on("pageerror", (e) => console.log("ERROR", e.message));
    await p.goto(`http://localhost:${server.address().port}/unveil/${film}.html`);
    await p.waitForFunction(() => document.title === "ready", null, { timeout: 120000 });
    while (next < times.length) {
      const i = next++;
      const out = path.join(OUT, `${String(i).padStart(5, "0")}.jpg`);
      if (!at && fs.existsSync(out)) continue; // go on from where an earlier run stopped
      const url = await p.evaluate((t) => (window.film.draw(t), document.getElementById("c").toDataURL("image/jpeg", 0.96)), times[i]);
      fs.writeFileSync(out, Buffer.from(url.split(",")[1], "base64"));
    }
    await b.close();
  }));
  server.close();
})();
