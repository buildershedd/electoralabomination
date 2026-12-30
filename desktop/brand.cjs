// After an update the new app can still be sitting in the old name: the updater
// writes into whatever the install was called, and the desktop keeps the old
// icon. The first start of a version renames what people see to elabs and
// points the icon at this build. Settings stay where they were (userData is
// already "Electoral Abomination"). The .exe name stays too: older Windows
// updates look for it.
const { app } = require("electron");
const fs = require("node:fs");
const path = require("node:path");
const { spawn } = require("node:child_process");

const MARK = "elabs-brand";

function marked(version) {
  try {
    return fs.readFileSync(path.join(app.getPath("userData"), MARK), "utf8").trim() === version;
  } catch {
    return false;
  }
}

function stamp(version) {
  try {
    const dir = app.getPath("userData");
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, MARK), version);
  } catch {
    /* it will try again next launch */
  }
}

function sh(cmd, args, env) {
  try {
    spawn(cmd, args, { detached: true, stdio: "ignore", windowsHide: true, env: env || process.env }).unref();
  } catch {
    /* the tool isn't on this machine */
  }
}

// Renaming the bundle under a running app leaves it unable to find its own files (the page, the preload, the
// helper processes are all asked for by the old path). So a small helper waits for this process to end first.
function rebrandMac() {
  const bundle = path.resolve(process.execPath, "..", "..", "..");
  if (!bundle.endsWith(".app")) return true;
  const ls = "/System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister";
  const icns = path.join(bundle, "Contents", "Resources", "icon.icns");
  if (fs.existsSync(icns)) app.dock.setIcon(icns);
  const dest = path.join(path.dirname(bundle), "elabs.app");
  if (path.basename(bundle) !== "elabs.app" && !fs.existsSync(dest)) {
    const later = 'while kill -0 "$1" 2>/dev/null; do sleep 1; done; [ -e "$3" ] || { mv "$2" "$3" && touch "$3" && "$4" -f "$3"; }';
    sh("/bin/sh", ["-c", later, "sh", String(process.pid), bundle, dest, ls]);
    return false; // not done until the name has changed: look again next launch
  }
  const now = new Date();
  try {
    fs.utimesSync(bundle, now, now);
  } catch {
    /* Finder may keep the old picture until the next login */
  }
  if (fs.existsSync(ls)) sh(ls, ["-f", bundle]);
  return true;
}

function rebrandWin() {
  const exe = process.execPath;
  const ps = [
    "$exe = $env:ELABS_EXE",
    "$sh = New-Object -ComObject WScript.Shell",
    "$roots = @(",
    "  [Environment]::GetFolderPath('Desktop'),",
    "  [Environment]::GetFolderPath('Programs'),",
    "  [Environment]::GetFolderPath('CommonDesktopDirectory'),",
    "  [Environment]::GetFolderPath('CommonPrograms')",
    ")",
    "foreach ($root in $roots) {",
    "  if (-not $root -or -not (Test-Path -LiteralPath $root)) { continue }",
    "  Get-ChildItem -LiteralPath $root -Filter *.lnk -Recurse -ErrorAction SilentlyContinue | ForEach-Object {",
    "    $lnk = $sh.CreateShortcut($_.FullName)",
    "    $target = [string]$lnk.TargetPath",
    // by the program's own name: a path through an "Electoral Abomination" folder may lead to anything
    "    $leaf = if ($target) { [IO.Path]::GetFileName($target) } else { '' }",
    "    if ($target -ne $exe -and @('electoral-abomination.exe', 'Electoral Abomination.exe') -notcontains $leaf) { return }",
    "    $lnk.TargetPath = $exe",
    "    $lnk.WorkingDirectory = Split-Path -Parent $exe",
    "    $lnk.IconLocation = \"$exe,0\"",
    "    $lnk.Description = 'elabs'",
    "    $lnk.Save()",
    "    if ($_.BaseName -match 'Electoral') {",
    "      $dest = Join-Path $_.DirectoryName 'elabs.lnk'",
    "      if (-not (Test-Path -LiteralPath $dest)) { Rename-Item -LiteralPath $_.FullName -NewName 'elabs.lnk' }",
    "    }",
    "  }",
    "}",
  ].join("\n");
  sh("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", ps], { ...process.env, ELABS_EXE: exe });
}

/** Whether a menu entry starts this app (by the program it runs, never by a file or folder it merely opens). */
function electronDesktop(text, oldImg) {
  const exec = (text.match(/^Exec=(.*)$/m) || ["", ""])[1].replace(/^env\s+(\S+=\S*\s+)*/, "");
  const program = exec.match(/^"([^"]*)"|^(\S+)/);
  const file = program ? program[1] || program[2] : "";
  if (oldImg && file === oldImg) return true;
  const base = path.basename(file);
  if (/-native\b|electoral-abomination-(gtk|qt|tty)/.test(base)) return false; // the native app keeps its own
  return base === "electoral-abomination" || /^electoral[ _-]?abomination.*\.appimage$/i.test(base);
}

function rebrandLinux() {
  const home = app.getPath("home");
  const oldImg = process.env.APPIMAGE || "";
  let img = oldImg;
  if (img && !/^elabs/i.test(path.basename(img)) && /electoral/i.test(path.basename(img))) {
    const dest = path.join(path.dirname(img), "elabs.AppImage");
    if (!fs.existsSync(dest)) {
      fs.renameSync(img, dest);
      img = dest;
      process.env.APPIMAGE = dest;
    }
  }
  const iconSrc = path.join(__dirname, "build", "linux", "adwaita", "256x256.png");
  const iconDir = path.join(home, ".local", "share", "icons", "hicolor", "256x256", "apps");
  if (fs.existsSync(iconSrc)) {
    fs.mkdirSync(iconDir, { recursive: true });
    fs.copyFileSync(iconSrc, path.join(iconDir, "elabs.png"));
  }
  const apps = path.join(home, ".local", "share", "applications");
  if (!fs.existsSync(apps)) return;
  for (const name of fs.readdirSync(apps)) {
    if (!name.endsWith(".desktop")) continue;
    const file = path.join(apps, name);
    let text;
    try {
      text = fs.readFileSync(file, "utf8");
    } catch {
      continue;
    }
    if (!electronDesktop(text, oldImg)) continue;
    let next = text.replace(/^Name(\[[^\]]*\])?=.*/gm, "Name$1=elabs").replace(/^Icon=.*/gm, "Icon=elabs");
    if (img && (oldImg && text.includes(oldImg) || /electoral-abomination(?!-(gtk|qt|tty))/.test(text))) {
      next = next.replace(/^Exec=.*/gm, `Exec=${img.includes(" ") ? `"${img}"` : img} %U`);
    }
    if (next !== text) fs.writeFileSync(file, next);
    if (/electoral/i.test(name)) {
      const dest = path.join(apps, "elabs.desktop");
      if (file !== dest && !fs.existsSync(dest)) fs.renameSync(file, dest);
    }
  }
  sh("update-desktop-database", [apps]);
  sh("gtk-update-icon-cache", ["-f", "-t", path.join(home, ".local", "share", "icons", "hicolor")]);
}

/** Once per version, on a packaged app. A development run leaves the folder alone. */
function rebrand() {
  if (!app.isPackaged) return;
  const version = app.getVersion();
  if (marked(version)) return;
  let done = true;
  try {
    if (process.platform === "darwin") done = rebrandMac();
    else if (process.platform === "win32") rebrandWin();
    else rebrandLinux();
  } catch (e) {
    console.error(`elabs: couldn't rename the app (${e && e.message ? e.message : e}).`);
  }
  if (done) stamp(version);
}

module.exports = { rebrand };
