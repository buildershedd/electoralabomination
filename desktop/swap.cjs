// The Mac updater's shell script (updater.cjs): once the app has quit, put the new bundle at `dest`.
// Every step that fails leaves the apps that were there, and the running one (`bundle`) is removed
// only once the new one is in its place.
const q = (p) => `'${String(p).replace(/'/g, `'\\''`)}'`;

function swapScript({ pid, fresh, dest, bundle, dir, copy = "/usr/bin/ditto", open = "/usr/bin/open" }) {
  const next = q(`${dest}.new`);
  const aside = q(`${dest}.old`);
  return [
    "#!/bin/sh",
    `while kill -0 ${Number(pid)} 2>/dev/null; do sleep 0.3; done`,
    `give_up() { rm -rf ${next}; ${open} ${q(bundle)}; exit 1; }`,
    `rm -rf ${next} ${aside}`,
    `${copy} ${q(fresh)} ${next} || give_up`,
    `if [ -e ${q(dest)} ]; then mv ${q(dest)} ${aside} || give_up; fi`,
    `mv ${next} ${q(dest)} || { [ -e ${aside} ] && mv ${aside} ${q(dest)}; give_up; }`,
    `rm -rf ${aside}`,
    dest !== bundle ? `rm -rf ${q(bundle)}` : "",
    `/usr/bin/xattr -dr com.apple.quarantine ${q(dest)} 2>/dev/null`,
    `/usr/bin/touch ${q(dest)}`,
    `${open} ${q(dest)}`,
    `rm -rf ${q(dir)}`,
  ]
    .filter(Boolean)
    .join("\n");
}

module.exports = { swapScript };
