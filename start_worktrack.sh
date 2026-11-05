#!/bin/bash
# WorkTrack AI - Automated Daily Work Tracker & Assistant
DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$DIR"

if [ ! -d "venv" ]; then
    echo "Creating virtual environment..."
    python3 -m venv venv
    ./venv/bin/pip install --upgrade pip
    ./venv/bin/pip install fastapi uvicorn pydantic openpyxl watchdog requests python-dateutil
fi

echo "Starting WorkTrack AI..."
exec ./venv/bin/python3 main.py run
