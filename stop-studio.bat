@echo off
title Stop OA-Forge Studio
echo Stopping OA-Forge servers...

:: Kill processes running on port 8000 and 5173
for /f "tokens=5" %%a in ('netstat -aon ^| findstr :8000') do taskkill /f /pid %%a 2>nul
for /f "tokens=5" %%a in ('netstat -aon ^| findstr :5173') do taskkill /f /pid %%a 2>nul

echo OA-Forge has been stopped.
timeout /t 2 /nobreak >nul
exit
