@echo off
chcp 65001 >nul
setlocal
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
  echo.
  echo [ERROR] Node.js not found in PATH.
  echo Please install Node.js 18+ from https://nodejs.org/ and try again.
  echo.
  pause
  exit /b 1
)

node "%~dp0serve.mjs" %*
if errorlevel 1 pause
endlocal
