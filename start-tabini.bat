@echo off
setlocal
cd /d "%~dp0"

echo Starting Tabeeni...

where node >nul 2>nul
if errorlevel 1 (
    echo [ERROR] Node.js was not found in PATH. Please install Node.js 22+ and try again.
    pause
    exit /b 1
)

where cargo >nul 2>nul
if errorlevel 1 (
    echo [ERROR] Rust/Cargo was not found in PATH. Please install Rust and try again.
    pause
    exit /b 1
)

if not exist "ui\node_modules" (
    echo Installing frontend dependencies in ui\...
    call npm --prefix ui ci
    if errorlevel 1 (
        echo [ERROR] Failed to install frontend dependencies.
        pause
        exit /b 1
    )
)

echo Launching Tabeeni dev mode...
call ui\node_modules\.bin\tauri.cmd dev
if errorlevel 1 (
    echo [ERROR] Tabeeni exited with an error.
    pause
    exit /b 1
)

endlocal
exit /b 0
