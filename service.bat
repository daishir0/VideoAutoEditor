@echo off
setlocal

set BACKEND_DIR=%~dp0backend
set FRONTEND_DIR=%~dp0frontend
set BACKEND_PID_FILE=%BACKEND_DIR%\backend.pid
set FRONTEND_PID_FILE=%FRONTEND_DIR%\frontend.pid

if "%1"=="start" goto start
if "%1"=="stop" goto stop
if "%1"=="status" goto status
if "%1"=="restart" goto restart

echo Usage: service.bat [start^|stop^|status^|restart]
goto end

:start
echo Starting Video Auto Editor services...

REM Start backend
echo Starting backend...
cd /d %BACKEND_DIR%
if not exist venv (
    echo Creating Python virtual environment...
    python -m venv venv
)
call venv\Scripts\activate.bat
pip install -r requirements.txt >nul 2>&1
start /b cmd /c "uvicorn app.main:app --host 0.0.0.0 --port 8000 > backend.log 2>&1"
timeout /t 2 >nul
for /f "tokens=2" %%a in ('tasklist ^| findstr "python.exe"') do (
    echo %%a > %BACKEND_PID_FILE%
    goto backend_started
)
:backend_started
echo Backend started (PID: saved to backend.pid)

REM Start frontend
echo Starting frontend...
cd /d %FRONTEND_DIR%
if not exist node_modules (
    echo Installing npm packages...
    call npm install
)
start /b cmd /c "npm run dev > frontend.log 2>&1"
timeout /t 2 >nul
for /f "tokens=2" %%a in ('tasklist ^| findstr "node.exe"') do (
    echo %%a > %FRONTEND_PID_FILE%
    goto frontend_started
)
:frontend_started
echo Frontend started (PID: saved to frontend.pid)

echo.
echo Services started successfully!
echo Backend: http://localhost:8000
echo Frontend: http://localhost:3000
goto end

:stop
echo Stopping Video Auto Editor services...

if exist %BACKEND_PID_FILE% (
    echo Stopping backend...
    taskkill /F /IM python.exe >nul 2>&1
    del %BACKEND_PID_FILE%
    echo Backend stopped
) else (
    echo Backend is not running
)

if exist %FRONTEND_PID_FILE% (
    echo Stopping frontend...
    taskkill /F /IM node.exe >nul 2>&1
    del %FRONTEND_PID_FILE%
    echo Frontend stopped
) else (
    echo Frontend is not running
)

echo Services stopped
goto end

:status
echo Video Auto Editor service status:
echo.

if exist %BACKEND_PID_FILE% (
    echo Backend: RUNNING
) else (
    echo Backend: STOPPED
)

if exist %FRONTEND_PID_FILE% (
    echo Frontend: RUNNING
) else (
    echo Frontend: STOPPED
)
goto end

:restart
call %0 stop
timeout /t 2 >nul
call %0 start
goto end

:end
endlocal
