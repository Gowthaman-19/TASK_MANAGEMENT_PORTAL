@echo off
title Intern Task Portal Launcher
echo ========================================================
echo         INTERN TASK MANAGEMENT PORTAL
echo ========================================================
echo.
echo Starting Backend API Server (Port 5000)...
start "API Server - Port 5000" cmd /k "cd /d "%~dp0server" && node index.js"

echo Waiting for API to initialize...
ping 127.0.0.1 -n 3 >nul

echo Starting Frontend Dev Server (Port 3000)...
start "Frontend Client - Port 3000" cmd /k "cd /d "%~dp0client" && npm run dev"

echo.
echo ========================================================
echo   Servers launched!
echo   - API:      http://localhost:5000
echo   - Frontend: http://localhost:3000
echo ========================================================
echo.
pause
