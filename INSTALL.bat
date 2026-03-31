@echo off
title DialPro - Installation
echo.
echo  ====================================
echo    DialPro Auto-Dialer CRM Installer
echo  ====================================
echo.

:: Check for Node.js
where node >nul 2>nul
if %errorlevel% neq 0 (
    echo  [ERROR] Node.js is not installed!
    echo.
    echo  Please download and install Node.js from:
    echo  https://nodejs.org/  (LTS version recommended)
    echo.
    echo  After installing Node.js, run this script again.
    pause
    exit /b 1
)

for /f "tokens=*" %%i in ('node -v') do set NODE_VER=%%i
echo  Found Node.js %NODE_VER%
echo.

:: Install server dependencies
echo  [1/3] Installing server dependencies...
cd /d "%~dp0server"
call npm install
if %errorlevel% neq 0 (
    echo  [ERROR] Server install failed. Try deleting server\node_modules and running again.
    pause
    exit /b 1
)
echo  Server dependencies installed.
echo.

:: Install client dependencies
echo  [2/3] Installing client dependencies...
cd /d "%~dp0client"
call npm install
if %errorlevel% neq 0 (
    echo  [ERROR] Client install failed. Try deleting client\node_modules and running again.
    pause
    exit /b 1
)
echo  Client dependencies installed.
echo.

:: Build client
echo  [3/3] Building client...
call npm run build
if %errorlevel% neq 0 (
    echo  [ERROR] Client build failed.
    pause
    exit /b 1
)
echo  Client built successfully.
echo.

echo  ====================================
echo    Installation Complete!
echo  ====================================
echo.
echo  Run START.bat to launch DialPro.
echo.
pause
