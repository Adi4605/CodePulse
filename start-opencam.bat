@echo off
title OpenCam - Phone Webcam Server
cd /d "%~dp0"
echo =====================================================
echo   📷 Starting OpenCam Desktop Server...
echo =====================================================
node desktop/server.js
pause
