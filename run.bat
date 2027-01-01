@echo off
chcp 65001 >nul
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js is not installed or not in PATH. Install Node.js 22 LTS from https://nodejs.org
  pause
  exit /b 1
)
call npm run setup
if errorlevel 1 (
  echo Setup failed.
  pause
  exit /b 1
)
echo.
echo GramLOOT is starting...
echo Frontend: http://localhost:5173
echo Stop with Ctrl+C
call npm run dev:full
pause
