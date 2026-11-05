@echo off
cd /d "%~dp0"
echo ========================================================
echo Starting WorkTrack AI Agent on this computer...
echo ========================================================

python --version >nul 2>&1
if errorlevel 1 (
    echo [ERROR] Python 3 is required. Please install Python 3.
    pause
    exit /b 1
)

if not exist "venv" (
    echo Setting up local environment (first time only)...
    python -m venv venv
    venv\Scripts\pip install -r requirements.txt
)

echo Opening WorkTrack AI Dashboard: http://127.0.0.1:8765
start http://127.0.0.1:8765
venv\Scripts\python main.py run
pause
