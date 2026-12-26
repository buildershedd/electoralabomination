// The graphics on Linux: which display system the window opens on, and what happens when the process that
// draws it dies. This runs before anything else in main.cjs.
//
// KDE blurs what is behind a window that asks for it, and Electron has no way to ask. There are two ways round:
//
// Wayland: the app replaces itself, once, with itself plus native/ea-blur.so (LD_PRELOAD), which adds the request to
// what Chromium tells the compositor. Every blur effect for KWin goes by it, KDE's own and the ones people add.
//
// X11: a property on the window (main.cjs sets it with xprop), which KDE's own effect goes by. On a Wayland session,
// where the first way can't be had, the window then has to be an X11 one, under XWayland. Electron picks
// Wayland or X11 before main.cjs runs, so app.commandLine.appendSwitch("ozone-platform", "x11") comes too late:
// the window opens on Wayland, only the graphics process is told X11, it looks for a window that isn't there and
// crashes three times (exit_code=139, then "XGetWindowAttributes failed for window 1"), and nothing ever shows.
// So here too the app replaces itself, with that switch on the command line.
//
// If the graphics process still dies as the app starts, the app starts again one step down, and remembers the
// step until the next version:
//   0  everything: the KDE blur and the speed switches (with the Wayland blur there are two more tries on this step:
//      without the switches, then the X11 blur)
//   1  plain: an opaque window on the desktop's own display system, Chromium's own choices
//   2  no graphics card at all
// ELECTORAL_GRAPHICS=0, 1 or 2 picks a step for one run, and ELECTORAL_GRAPHICS=x11 the X11 window.
const { app } = require("electron");
const { spawn, execFileSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");

const linux = process.platform === "linux";
const FILE = () => path.join(app.getPath("userData"), "graphics.json");
const START = 30_000; // a crash later than this is one-off: Chromium restarts the process by itself
const X11 = "--ozone-platform=x11";

// set by the process this one took over from, and by ea-blur.so; not passed on (an update starts the new version from here)
const { ELECTORAL_BLUR: tookOver, EA_BLUR: granted, EA_BLUR_FD: pipe } = process.env;
for (const k of ["ELECTORAL_BLUR", "EA_BLUR", "EA_BLUR_FD"]) delete process.env[k];

function remembered() {
  try {
    const v = JSON.parse(fs.readFileSync(FILE(), "utf8"));
    if (v.version === app.getVersion() && [0, 1, 2].includes(v.step)) return { step: v.step, plain: !!v.plain, onlyX11: !!v.x11 };
  } catch {
    /* none yet */
  }
  return { step: 0 };
}

const asked = process.env.ELECTORAL_GRAPHICS;
/** the step this run uses (always 0 outside Linux) */
const { step, plain = false, onlyX11 = false } = !linux
  ? { step: 0 }
  : /^[012]$/.test(asked ?? "")
    ? { step: Number(asked) }
    : asked === "x11"
      ? { step: 0, onlyX11: true }
      : remembered();
let way = ""; // how KDE blurs behind this run's window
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

/** The library that asks for the blur on Wayland; undefined where it can't be used (LD_PRELOAD splits at spaces and colons). */
function library() {
  if (process.arch !== "x64") return undefined;
  const file = path.join(app.isPackaged ? process.resourcesPath : path.join(__dirname, "native"), "ea-blur.so");
  return !/[\s:]/.test(file) && fs.existsSync(file) ? file : undefined;
}

/** Goes on as a new run of the app: the same process, so an AppImage's files stay where they are. */
function become(way, args, env) {
  try {
    const typed = process.argv.slice(1).filter((a) => a !== X11);
    process.execve(process.execPath, [process.execPath, ...args, ...typed], { ...process.env, ...env, ELECTORAL_BLUR: way });
  } catch {
    /* it couldn't: this run goes on as it is */
  }
}

/** How KDE blurs behind this run's window: "wayland", "x11", or "" for not at all. It may replace the process (see above). */
function kdeBlur() {
  way = findWay();
  if (linux) console.log(`Electoral Abomination: graphics step ${step}${plain ? ", plain" : ""}${onlyX11 ? ", X11 asked for" : ""}; blur behind the window: ${way || "none"}${granted ? ` (KDE says ${granted})` : ""}.`);
  return way;
}
function findWay() {
  if (!linux || step !== 0 || process.env.ELECTORAL_NO_TRANSPARENCY === "1") return "";
  if (!/kde/i.test(process.env.XDG_CURRENT_DESKTOP ?? "")) return "";
  // Electron has written its own choice there by now
  const x11 = app.commandLine.getSwitchValue("ozone-platform") === "x11" || !process.env.WAYLAND_DISPLAY;
  const can = typeof process.execve === "function";
  // 3.8 opened only with --ozone-platform=x11 typed after its name, and many a menu entry still says so. That window
  // can't have the blur of added effects, so the switch no longer decides; ELECTORAL_GRAPHICS=x11 does
  if (process.env.WAYLAND_DISPLAY && !onlyX11) {
    // ("no": nothing that blurs is on, or it doesn't say so; then the X11 way is as good as any)
    if (!x11 && (granted === "ext" || granted === "kde")) return "wayland";
    const lib = library();
    if (!tookOver && can && lib) {
      const before = process.env.LD_PRELOAD;
      become("wayland", [], { LD_PRELOAD: before ? `${lib}:${before}` : lib, EA_BLUR_PRELOAD: before ?? "" });
    }
  }
  if (!xprop || !process.env.DISPLAY) return "";
  if (x11) return "x11";
  // (another typed --ozone-platform is the person's own choice)
  if (tookOver === "x11" || process.argv.some((a) => a.startsWith("--ozone-platform="))) return "";
  if (can && x11Answers()) become("x11", [X11], {});
  return "";
}

/**
 * On Wayland: which part of the window is blurred behind, as [width, height, x, y, w, h, x, y, w, h, …] in the page's
 * own pixels (the first two are the page's size), or [] for none. It shows with the window's next frame.
 */
function blurBehind(list) {
  if (!pipe) return false;
  const n = list.slice(0, 2 + 4 * 96).map((v) => Math.max(0, Math.min(99999, Math.round(Number(v) || 0))));
  try {
    fs.writeSync(Number(pipe), `${n.length >= 6 ? n.join(" ") : "-"}\n`);
    return true;
  } catch {
    return false;
  }
}

/** Starts the app again once this one has gone. An AppImage's files go with it, so the AppImage itself is started. */
function startAgain(before) {
  const file = process.env.APPIMAGE || process.execPath;
  const env = { ...process.env };
  delete env.ELECTORAL_GRAPHICS;
  const args = process.argv.slice(1).filter((a) => !(tookOver === "x11" && a === X11));
  spawn("/bin/sh", ["-c", 'sleep 1; exec "$0" "$@"', file, ...args], { detached: true, stdio: "inherit", env }).unref();
  before?.();
  app.exit(0);
}

/** Watch the graphics process while the app starts; `before` runs just before a restart (the port is let go). */
function watch(before) {
  if (!linux || step === 2) return;
  const began = Date.now();
  let crashes = 0, done = false;
  // (closing, or everything being told to stop: what goes then goes for that reason)
  app.once("before-quit", () => (done = true));
  app.on("child-process-gone", (_e, d) => {
    if (d.reason === "killed") done = true;
    if (done || d.type !== "GPU" || d.reason === "clean-exit" || Date.now() - began > START) return;
    // told to stop (logging out, say) isn't a crash; 128 and up is the signal as the sandbox passes it on
    if ([130, 137, 143].includes(d.exitCode)) return;
    if (++crashes < 2) return;
    done = true;
    try {
      fs.mkdirSync(app.getPath("userData"), { recursive: true });
      const next = way !== "wayland" ? { step: step + 1 } : plain ? { step: 0, x11: true } : { step: 0, plain: true };
      fs.writeFileSync(FILE(), JSON.stringify({ version: app.getVersion(), ...next }));
    } catch {
      return; // it couldn't be remembered: starting again would only crash the same way
    }
    console.error(`Electoral Abomination: the graphics process crashed; starting again with ${way === "wayland" ? (plain ? "an X11 window" : "Chromium's own choices") : step === 0 ? "plain graphics" : "the graphics card off"}.`);
    startAgain(before);
  });
}

module.exports = { step, plain, xprop, kdeBlur, blurBehind, watch };
