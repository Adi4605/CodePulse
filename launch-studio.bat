@echo off
title CodePulse Studio Launcher
echo ========================================================
echo           Starting CodePulse Arena...
echo ========================================================
echo.

:: 1. Start Python FastAPI backend in the background
echo [1/3] Starting backend server (FastAPI)...
start "CodePulse Backend" /min cmd /c "cd /d "%~dp0backend" && (py -3.12 -m uvicorn main:app --host 127.0.0.1 --port 8000 || python -m uvicorn main:app --host 127.0.0.1 --port 8000)"

:: 2. Start Vite React frontend in the background
echo [2/3] Starting frontend interface (Vite)...
start "CodePulse Frontend" /min cmd /c "cd /d "%~dp0frontend" && npm run dev -- --host 127.0.0.1 --port 5173"

:: 3. Wait 3 seconds for servers to initialize
echo [3/3] Launching CodePulse in your browser...
timeout /t 3 /nobreak >nul

:: 4. Open default web browser
start http://localhost:5173/

echo.
echo ========================================================
echo   CodePulse is running at http://localhost:5173/
echo   You can minimize this window or close it.
echo ========================================================
exit
