@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>&1
if errorlevel 1 (
 echo Bitte Node.js 22.20 oder neuer installieren.
 pause
 exit /b 1
)
if not defined PORT set PORT=5188
if not exist node_modules\ws (
 call npm ci
 if errorlevel 1 goto problem
)
echo Dieses Fenster beim Spielen offen lassen.
call npm run desktop
if not errorlevel 1 exit /b 0
:problem
echo Start fehlgeschlagen. Bitte Meldung oben pruefen.
pause
exit /b 1
