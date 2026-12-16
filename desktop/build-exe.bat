@echo off
title Muse Six Windows .EXE Builder
echo ============================================
echo   Muse Six - Windows .EXE Installer Builder
echo ============================================
echo.
where node >nul 2>nul
if %errorlevel% neq 0 (
  echo [!] Node.js is required. Download from https://nodejs.org/ and run this script again.
  pause
  exit /b 1
)
echo [1/2] Installing Electron and electron-builder...
call npm install
if %errorlevel% neq 0 (
  echo [!] npm install failed.
  pause
  exit /b 1
)
echo [2/2] Building Muse Six Windows .exe installer...
call npm run build:exe
if %errorlevel% neq 0 (
  echo [!] Build failed.
  pause
  exit /b 1
)
echo.
echo Done! Your installer is ready inside the "dist" folder.
explorer dist
pause
