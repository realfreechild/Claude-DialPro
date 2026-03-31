@echo off
title DialPro - Auto-Dialer CRM
echo.
echo  ========================
echo    DialPro Starting...
echo  ========================
echo.

:: Check if client is built
if not exist "%~dp0client\dist\index.html" (
    echo  [!] Client not built yet. Running build...
    cd /d "%~dp0client"
    call npm run build
    if %errorlevel% neq 0 (
        echo  [ERROR] Build failed. Run INSTALL.bat first.
        pause
        exit /b 1
    )
)

:: Start server
cd /d "%~dp0server"
echo  Server starting on http://localhost:3001
echo.
echo  Open your browser to: http://localhost:3001
echo.
echo  Press Ctrl+C to stop the server.
echo  ========================
echo.

:: Open browser after a short delay
start "" cmd /c "timeout /t 2 /nobreak >nul && start http://localhost:3001"

node src/index.js
