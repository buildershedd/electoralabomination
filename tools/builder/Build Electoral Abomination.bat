@echo off
rem Windows: double-click to open the Electoral Abomination Builder in your browser.
cd /d "%~dp0\..\.."
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js is needed. Install Node.js 22 or newer from https://nodejs.org/ and open this again.
  start https://nodejs.org/
  pause
  exit /b 1
)
node tools\builder\server.mjs
pause
