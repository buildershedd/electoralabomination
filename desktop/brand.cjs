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

function rebrandMac() {
  let bundle = path.resolve(process.execPath, "..", "..", "..");
  if (!bundle.endsWith(".app")) return;
  const dest = path.join(path.dirname(bundle), "elabs.app");
  if (path.basename(bundle) !== "elabs.app" && !fs.existsSync(dest)) {
    fs.renameSync(bundle, dest);
    bundle = dest;
  }
  const now = new Date();
  try {
    fs.utimesSync(bundle, now, now);
  } catch {
    /* Finder may keep the old picture until the next login */
  }
  const ls = "/System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister";
  if (fs.existsSync(ls)) sh(ls, ["-f", bundle]);
  const icns = path.join(bundle, "Contents", "Resources", "icon.icns");
  if (fs.existsSync(icns)) app.dock.setIcon(icns);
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
    "    if ($target -ne $exe -and $target -notmatch 'electoral-abomination|Electoral Abomination') { return }",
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

function electronDesktop(text, oldImg) {
  const exec = (text.match(/^Exec=.*$/m) || [""])[0];
  if (/electoral-abomination-(gtk|qt|tty)/.test(exec)) return false;
  if (oldImg && (exec.includes(oldImg) || text.includes(oldImg))) return true;
  if (/AppImage/.test(exec) && /electoral|elabs/i.test(text)) return true;
  if (/electoral-abomination/.test(exec)) return true;
  return /Electoral Abomination/.test(text) && /Exec=/.test(text);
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
  try {
    if (process.platform === "darwin") rebrandMac();
    else if (process.platform === "win32") rebrandWin();
    else rebrandLinux();
  } catch (e) {
    console.error(`elabs: couldn't rename the app (${e && e.message ? e.message : e}).`);
  }
  stamp(version);
}

module.exports = { rebrand };
