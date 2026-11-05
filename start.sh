#!/usr/bin/env bash
set -e
cd "$(dirname "$0")"

echo "========================================================"
echo "🚀 Starting WorkTrack AI Agent on this computer..."
echo "========================================================"

# Check Python 3
if ! command -v python3 &>/dev/null; then
  echo "❌ Error: Python 3 is required. Please install Python 3."
  exit 1
fi

# Set up virtual environment if not present
if [ ! -d "venv" ]; then
  echo "📦 Setting up local environment (first time only)..."
  python3 -m venv venv
  ./venv/bin/pip install -r requirements.txt
fi

echo "🌐 Opening WorkTrack AI Dashboard: http://127.0.0.1:8765"
if command -v xdg-open &>/dev/null; then
  (sleep 2 && xdg-open http://127.0.0.1:8765) &
elif command -v open &>/dev/null; then
  (sleep 2 && open http://127.0.0.1:8765) &
fi

./venv/bin/python3 main.py run
