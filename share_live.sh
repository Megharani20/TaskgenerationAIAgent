#!/bin/bash
# WorkTrack AI - Free Live HTTPS Sharing with Permission Passcode
DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$DIR"

echo "================================================================="
echo " 🌐 WorkTrack AI — Live Public Sharing Setup"
echo "================================================================="

# Check if cloudflared is installed
if ! command -v cloudflared &> /dev/null; then
    echo "⚠️  'cloudflared' is not installed yet."
    echo ""
    echo "To install it for free on Ubuntu, run:"
    echo "  curl -L --output cloudflared.deb https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-linux-amd64.deb"
    echo "  sudo dpkg -i cloudflared.deb"
    echo ""
    exit 1
fi

# Ensure WorkTrack server is running
if ! curl -s http://127.0.0.1:8765/api/health | grep -q "ok"; then
    echo "🚀 Starting WorkTrack AI local backend..."
    ./venv/bin/python3 main.py run &
    sleep 3
fi

echo ""
echo "🔒 Permission Passcode Gate: ACTIVE"
echo "🔑 Default Access Passcode: 2026 (Change anytime in worktrack/config.py)"
echo ""
echo "Creating your secure, free live HTTPS URL..."
echo "-----------------------------------------------------------------"

cloudflared tunnel --url http://localhost:8765
