// The graphics on Linux: how the window is drawn, and what happens when the process that draws it dies.
//
// Chromium shuts its graphics process in a sandbox with a fixed list of files it may open, and Mesa 25's own
// driver folder (/usr/lib/gbm/dri_gbm.so) isn't on it. On Arch, Fedora and others the driver is refused
// ("MESA-LOADER: failed to open dri … Permission denied"), the process crashes three times (exit_code=139)
// and the window stays empty or is drawn slowly by the CPU. So that one process runs without its sandbox here.
// It only ever draws this app's own page; the page itself keeps its sandbox.
//
// If the process still dies as the app starts, the app starts again one step down, and remembers the step until
// the next version:
//   0  everything: the KDE blur (under XWayland on Wayland) and the speed switches
//   1  plain: an opaque window on the desktop's own display system, Chromium's own choices
//   2  no graphics card at all
// ELECTORAL_GRAPHICS=0, 1 or 2 picks a step for one run.
const { app } = require("electron");
const { spawn } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");

const FILE = () => path.join(app.getPath("userData"), "graphics.json");
const START = 30_000; // a crash later than this is one-off: Chromium restarts the process by itself

function remembered() {
  try {
    const v = JSON.parse(fs.readFileSync(FILE(), "utf8"));
    if (v.version === app.getVersion() && (v.step === 1 || v.step === 2)) return v.step;
  } catch {
    /* none yet */
  }
  return 0;
}

const asked = process.env.ELECTORAL_GRAPHICS;
/** the step this run uses (always 0 outside Linux) */
const step = process.platform !== "linux" ? 0 : /^[012]$/.test(asked ?? "") ? Number(asked) : remembered();

if (process.platform === "linux") app.commandLine.appendSwitch("disable-gpu-sandbox");
if (step === 2) app.disableHardwareAcceleration();

/** Starts the app again once this one has gone. An AppImage's files go with it, so the AppImage itself is started. */
function startAgain(before) {
  const file = process.env.APPIMAGE || process.execPath;
  const env = { ...process.env };
  delete env.ELECTORAL_GRAPHICS;
  spawn("/bin/sh", ["-c", 'sleep 1; exec "$0" "$@"', file, ...process.argv.slice(1)], { detached: true, stdio: "inherit", env }).unref();
  before?.();
  app.exit(0);
}

/** Watch the graphics process while the app starts; `before` runs just before a restart (the port is let go). */
function watch(before) {
  if (process.platform !== "linux" || step === 2) return;
  const began = Date.now();
  let crashes = 0, done = false;
  app.on("child-process-gone", (_e, d) => {
    if (done || d.type !== "GPU" || d.reason === "clean-exit" || Date.now() - began > START) return;
    if (++crashes < 2) return;
    done = true;
    try {
      fs.mkdirSync(app.getPath("userData"), { recursive: true });
      fs.writeFileSync(FILE(), JSON.stringify({ version: app.getVersion(), step: step + 1 }));
    } catch {
      return; // it couldn't be remembered: starting again would only crash the same way
    }
    console.error(`Electoral Abomination: the graphics process crashed; starting again with ${step === 0 ? "plain graphics" : "the graphics card off"}.`);
    startAgain(before);
  });
}

module.exports = { step, watch };
