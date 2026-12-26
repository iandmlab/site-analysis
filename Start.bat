@echo off
rem I&M Site Analysis: double-click to start (Windows 10 / 11, 64-bit). No administrator rights, nothing installed on the system:
rem Node.js goes into runtime\ and the libraries into node_modules\, both inside this folder.
rem Paths stay relative on purpose: curl and tar cannot take a folder name with Vietnamese letters as an argument.
setlocal
title I^&M Site Analysis
cd /d "%~dp0"
set "NODE_V=v24.18.0"
set "NODE_SHA=0ae68406b42d7725661da979b1403ec9926da205c6770827f33aac9d8f26e821"
set "NODE_DIR=node-%NODE_V%-win-x64"
set "SYS=%SystemRoot%\System32"
if not defined IANDM_PORT set "IANDM_PORT=5178"
set "URL=http://localhost:%IANDM_PORT%/"

echo.
echo   I^&M Site Analysis
echo.
if not exist package.json (
  echo   This file is still inside the ZIP.
  echo   Close this window, right-click the ZIP, choose "Extract All...", then open Start.bat in the new folder.
  goto :stop
)

rem Windows allows 260 characters per path; the deepest library file needs 140 of them
set "HERE=%CD%"
if not "%HERE:~110,1%"=="" (
  echo   This folder is too deep for Windows: its full path is longer than 110 characters.
  echo   Move the folder somewhere shorter, for example C:\site-analysis, then open Start.bat there.
  goto :stop
)

"%SYS%\curl.exe" -s -f -o nul --max-time 3 "%URL%packs/index.json" && (
  echo   Already running: opening %URL%
  start "" "%URL%"
  exit /b 0
)

if exist runtime\node\node.exe goto :libs
echo   [1/3] Downloading Node.js (35 MB, first time only^)
if not exist runtime mkdir runtime
"%SYS%\curl.exe" -f -L --retry 3 -# -o runtime\node.zip "https://nodejs.org/dist/%NODE_V%/%NODE_DIR%.zip" || goto :net
"%SYS%\certutil.exe" -hashfile runtime\node.zip SHA256 | "%SYS%\findstr.exe" /i "%NODE_SHA%" >nul || goto :badfile
"%SYS%\tar.exe" -xf runtime\node.zip -C runtime || goto :badfile
move "runtime\%NODE_DIR%" runtime\node >nul || goto :badfile
del runtime\node.zip

:libs
set "PATH=%CD%\runtime\node;%PATH%"
"%SYS%\fc.exe" /b package-lock.json node_modules\.iandm-lock >nul 2>&1 && goto :run
echo   [2/3] Installing the app's libraries (first time only^)
call runtime\node\npm.cmd ci --no-audit --no-fund --no-update-notifier --loglevel=error || goto :net
copy /y package-lock.json node_modules\.iandm-lock >nul

:run
echo   [3/3] Starting. Your browser opens by itself: %URL%
echo.
echo   Keep this window open while you use the app. Close it to stop.
echo.
runtime\node\node.exe node_modules\vite\bin\vite.js --open --logLevel warn
echo   The app has stopped.
goto :stop

:net
echo.
echo   Something could not be downloaded. Check the internet connection, then open Start.bat again.
goto :stop
:badfile
if exist runtime\node.zip del runtime\node.zip
echo.
echo   The download is incomplete or damaged. Open Start.bat again.
:stop
echo.
pause
exit /b 1
