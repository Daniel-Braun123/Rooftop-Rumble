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
node --input-type=module -e "try{let r=await fetch('http://localhost:'+process.env.PORT,{signal:AbortSignal.timeout(1500)});process.exit((await r.text()).includes('Rooftop Rumble')?0:1)}catch{process.exit(1)}"
if not errorlevel 1 (
 start "" "http://localhost:%PORT%"
 exit /b 0
)
if not exist node_modules\ws (
 call npm ci
 if errorlevel 1 goto problem
)
if not exist dist\index.html (
 call npm run build
 if errorlevel 1 goto problem
)
echo Dieses Fenster beim Spielen offen lassen.
start "" /b node --input-type=module -e "import {execFile} from 'node:child_process';setTimeout(()=>execFile('explorer.exe',['http://localhost:'+process.env.PORT]),1400)"
call npm start
if not errorlevel 1 exit /b 0
:problem
echo Start fehlgeschlagen. Bitte Meldung oben pruefen.
pause
exit /b 1
