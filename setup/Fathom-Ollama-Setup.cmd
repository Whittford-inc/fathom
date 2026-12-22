@echo off
setlocal EnableExtensions DisableDelayedExpansion
title Fathom - Ollama setup
rem Installs Ollama if needed, lets the Fathom site talk to it, and downloads a model.
rem No administrator rights needed. Safe to run again.
set "SITE=https://whittford-inc.github.io"
set "PAGE=%SITE%/fathom/?ollama=on"
set "API=http://127.0.0.1:11434"
set "OLDIR=%LOCALAPPDATA%\Programs\Ollama"
set "CHANGED="

echo.
echo   Fathom - Ollama setup
echo   ---------------------
echo   This installs Ollama from ollama.com if you don't have it, allows
echo   %SITE% to use it, and downloads an AI model (2 to 5 GB).
echo   Close this window now if you don't want that.
echo.

echo [1/4] Allowing Fathom to use Ollama...
set "NEW=%SITE%"
if not defined OLLAMA_ORIGINS goto setorigins
set "NEW=%OLLAMA_ORIGINS%,%SITE%"
echo ",%OLLAMA_ORIGINS%," | find ",%SITE%," >nul
if not errorlevel 1 goto originsok
echo ",%OLLAMA_ORIGINS%," | find ",*," >nul
if not errorlevel 1 goto originsok
:setorigins
setx OLLAMA_ORIGINS "%NEW%" >nul
if errorlevel 1 goto failenv
set "OLLAMA_ORIGINS=%NEW%"
set "CHANGED=1"
:originsok

echo [2/4] Checking for Ollama...
call :findollama
if defined OLLAMA goto installed
echo       Downloading the Ollama installer. This can take a few minutes...
set "SETUP=%TEMP%\OllamaSetup.exe"
curl.exe -fL --retry 3 -o "%SETUP%" "https://ollama.com/download/OllamaSetup.exe"
if errorlevel 1 goto faildownload
powershell -NoProfile -Command "$s=Get-AuthenticodeSignature -LiteralPath $env:SETUP; if($s.Status -ne 'Valid' -or $s.SignerCertificate.Subject -notmatch 'Ollama'){exit 1}"
if errorlevel 1 goto failsignature
echo       Installing...
start "" /wait "%SETUP%" /SILENT
del "%SETUP%" >nul 2>&1
call :findollama
if not defined OLLAMA goto failinstall
set "CHANGED=1"
:installed

if not defined CHANGED goto start
echo       Restarting Ollama so the change takes effect...
taskkill /f /im "ollama app.exe" >nul 2>&1
taskkill /f /im ollama.exe >nul 2>&1
:start
echo [3/4] Starting Ollama...
curl.exe -fs -o nul "%API%/api/version"
if not errorlevel 1 goto up
if exist "%OLDIR%\ollama app.exe" (start "" "%OLDIR%\ollama app.exe") else (start "" /b "%OLLAMA%" serve >nul 2>&1)
set /a TRIES=0
:wait
curl.exe -fs -o nul "%API%/api/version"
if not errorlevel 1 goto up
set /a TRIES+=1
if %TRIES% geq 60 goto failstart
ping -n 2 127.0.0.1 >nul
goto wait
:up

rem 8B needs about 12 GB of memory to run well; smaller computers get the 3B model.
set "GB=0"
for /f %%g in ('powershell -NoProfile -Command "[int]((Get-CimInstance Win32_ComputerSystem).TotalPhysicalMemory/1GB)" 2^>nul') do set "GB=%%g"
set "MODEL=llama3.2:3b"
if %GB% geq 12 set "MODEL=llama3.1:8b"
"%OLLAMA%" list 2>nul | find "llama3.1:8b" >nul
if not errorlevel 1 set "MODEL=llama3.1:8b"
echo [4/4] Getting the AI model %MODEL%. This is the slow part...
"%OLLAMA%" pull %MODEL%
if errorlevel 1 goto failpull

echo.
echo   All done. Opening Fathom. If the browser asks to access your
echo   local network, choose Allow.
start "" "%PAGE%"
ping -n 9 127.0.0.1 >nul
exit /b 0

:findollama
set "OLLAMA="
if exist "%OLDIR%\ollama.exe" set "OLLAMA=%OLDIR%\ollama.exe"
if not defined OLLAMA for /f "delims=" %%p in ('where ollama.exe 2^>nul') do if not defined OLLAMA set "OLLAMA=%%p"
goto :eof

:failenv
set "WHY=Windows would not save the OLLAMA_ORIGINS setting."
goto fail
:faildownload
set "WHY=The Ollama installer could not be downloaded. Check your connection."
goto fail
:failsignature
del "%SETUP%" >nul 2>&1
set "WHY=The download could not be verified as coming from Ollama, so it was deleted."
goto fail
:failinstall
set "WHY=Ollama did not finish installing. Install it from ollama.com, then run this again."
goto fail
:failstart
set "WHY=Ollama did not start. Open it from the Start menu, then run this again."
goto fail
:failpull
set "WHY=The model did not finish downloading. Run this again to continue."
:fail
echo.
echo   Setup stopped: %WHY%
echo.
pause
exit /b 1
