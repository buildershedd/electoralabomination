// The graphics on Linux: which display system the window opens on, and what happens when the process that
// draws it dies. This runs before anything else in main.cjs.
//
// KDE's blur behind the window needs an X11 window (under XWayland on a Wayland session). Electron picks
// Wayland or X11 before main.cjs runs, so app.commandLine.appendSwitch("ozone-platform", "x11") comes too late:
// the window opens on Wayland, only the graphics process is told X11, it looks for a window that isn't there and
// crashes three times (exit_code=139, then "XGetWindowAttributes failed for window 1"), and nothing ever shows.
// So the app replaces itself, once, with itself plus that switch on the command line.
//
// If the graphics process still dies as the app starts, the app starts again one step down, and remembers the
// step until the next version:
//   0  everything: the KDE blur and the speed switches
//   1  plain: an opaque window on the desktop's own display system, Chromium's own choices
//   2  no graphics card at all
// ELECTORAL_GRAPHICS=0, 1 or 2 picks a step for one run.
const { app } = require("electron");
const { spawn, execFileSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");

const linux = process.platform === "linux";
const FILE = () => path.join(app.getPath("userData"), "graphics.json");
const START = 30_000; // a crash later than this is one-off: Chromium restarts the process by itself
const X11 = "--ozone-platform=x11";

// set by the process this one took over from; not passed on (an update starts the new version from here)
const tookOver = process.env.ELECTORAL_X11 === "1";
delete process.env.ELECTORAL_X11;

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
const step = !linux ? 0 : /^[012]$/.test(asked ?? "") ? Number(asked) : remembered();
if (step === 2) app.disableHardwareAcceleration();

/** the xprop tool, which asks KWin for the blur; undefined where there is none */
const xprop = !linux ? undefined : (process.env.PATH ?? "/usr/bin").split(":").map((d) => path.join(d, "xprop")).find((f) => {
  try {
    fs.accessSync(f, fs.constants.X_OK);
    return true;
  } catch {
    return false;
  }
});

/** Whether the X11 display answers: with the switch and no display, Electron would close without a window. */
function x11Answers() {
  try {
    execFileSync(xprop, ["-root", "_NET_SUPPORTING_WM_CHECK"], { timeout: 4000, stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
}

/** Whether KDE can blur behind this run's window. On Wayland it may replace the process (see above). */
function kdeBlur() {
  if (!linux || step !== 0 || !xprop || !process.env.DISPLAY) return false;
  if (!/kde/i.test(process.env.XDG_CURRENT_DESKTOP ?? "") || process.env.ELECTORAL_NO_TRANSPARENCY === "1") return false;
  if (!process.env.WAYLAND_DISPLAY) return true; // an X11 session
  // Electron has written its own choice there by now; only what was typed is the person's
  if (app.commandLine.getSwitchValue("ozone-platform") === "x11") return true;
  if (tookOver || process.argv.some((a) => a.startsWith("--ozone-platform="))) return false;
  if (typeof process.execve !== "function" || !x11Answers()) return false;
  try {
    // the same process goes on as the new one, so an AppImage's files stay where they are
    process.execve(process.execPath, [process.execPath, X11, ...process.argv.slice(1)], { ...process.env, ELECTORAL_X11: "1" });
  } catch {
    /* it couldn't: the window opens on Wayland, without the blur */
  }
  return false;
}

/** Starts the app again once this one has gone. An AppImage's files go with it, so the AppImage itself is started. */
function startAgain(before) {
  const file = process.env.APPIMAGE || process.execPath;
  const env = { ...process.env };
  delete env.ELECTORAL_GRAPHICS;
  const args = process.argv.slice(1).filter((a) => !(tookOver && a === X11));
  spawn("/bin/sh", ["-c", 'sleep 1; exec "$0" "$@"', file, ...args], { detached: true, stdio: "inherit", env }).unref();
  before?.();
  app.exit(0);
}

/** Watch the graphics process while the app starts; `before` runs just before a restart (the port is let go). */
function watch(before) {
  if (!linux || step === 2) return;
  const began = Date.now();
  let crashes = 0, done = false;
  app.on("child-process-gone", (_e, d) => {
    if (done || d.type !== "GPU" || d.reason === "clean-exit" || Date.now() - began > START) return;
    // told to stop (logging out, say) isn't a crash; 128 and up is the signal as the sandbox passes it on
    if (d.reason === "killed" || [130, 137, 143].includes(d.exitCode)) return;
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

module.exports = { step, xprop, kdeBlur, watch };
