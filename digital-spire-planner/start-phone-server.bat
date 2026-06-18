@echo off
cd /d "%~dp0"
set PORT=8765
set BUNDLED_PY=C:\Users\myc27\.cache\codex-runtimes\codex-primary-runtime\dependencies\python\python.exe

echo Digital Spire phone server
echo.
echo Open this on your Android phone:
echo http://192.168.31.165:%PORT%/
echo.
echo Keep this window open while playing.
echo Press Ctrl+C to stop.
echo.

where python >nul 2>nul
if %errorlevel%==0 (
  python -m http.server %PORT% --bind 0.0.0.0
) else (
  "%BUNDLED_PY%" -m http.server %PORT% --bind 0.0.0.0
)
