@echo off
setlocal
set PATH=C:\Program Files\nodejs;%PATH%
cd /d "%~dp0"
set PLAY=%~1
if "%PLAY%"=="" set PLAY=ONightDivine
"C:\Program Files\nodejs\node.exe" scripts\run-play.mjs %PLAY%
pause
