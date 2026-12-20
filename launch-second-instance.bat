@echo off
setlocal
set "ROOT=%~dp0"
set "EXE=%ROOT%target\release\Tabeeni.exe"
set "INSTANCE_DIR=%TEMP%\Tabeeni_Instance2"

if not exist "%EXE%" (
  echo [ERROR] Could not find portable build at:
  echo   %EXE%
  echo Run "npm run tauri build" inside ui\ first.
  pause
  exit /b 1
)

if not exist "%INSTANCE_DIR%" mkdir "%INSTANCE_DIR%"
if not exist "%INSTANCE_DIR%\webview2" mkdir "%INSTANCE_DIR%\webview2"

set "TABEENI_INSTANCE_DIR=%INSTANCE_DIR%"
set "WEBVIEW2_USER_DATA_FOLDER=%INSTANCE_DIR%\webview2"

echo Launching isolated Tabeeni second instance...
echo   Data/Cache: %INSTANCE_DIR%
start "" "%EXE%" --instance "%INSTANCE_DIR%"
endlocal
