import os
from pathlib import Path

# Base Paths
BASE_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = BASE_DIR / "data"
DATA_DIR.mkdir(parents=True, exist_ok=True)

# Database
DB_PATH = DATA_DIR / "worktrack.db"

# Antigravity Paths
ANTIGRAVITY_BASE = Path(os.path.expanduser("~/.gemini/antigravity"))
ANTIGRAVITY_DB_PATH = ANTIGRAVITY_BASE / "conversation_summaries.db"
ANTIGRAVITY_BRAIN_DIR = ANTIGRAVITY_BASE / "brain"

# Git Scan Roots (where to automatically discover repositories)
DEFAULT_SCAN_ROOTS = [
    os.path.expanduser("~/Documents"),
    os.path.expanduser("~/Documents/antigravity"),
    os.path.expanduser("~"),
]

# Monitored Project Folders (Can be extended by user in UI / config)
# Folders with these keywords in user home are automatically prioritized
AUTO_DETECT_KEYWORDS = ["bench", "hims", "hrms", "healthcare", "erpnext", "frappe", "antigravity"]

# Git user filters (default to current git user or megharani)
DEFAULT_GIT_AUTHORS = ["Megharani", "MegharaniD", "Megharani Devadiga"]

# LLM / AI Configuration
GEMINI_API_KEY = os.environ.get("GEMINI_API_KEY", "")
LLM_PROVIDER = os.environ.get("WORKTRACK_LLM_PROVIDER", "local_smart") # "local_smart" or "gemini"

# Server Configuration
SERVER_HOST = "127.0.0.1"
SERVER_PORT = 8765

# Background Polling: Default False (On-Demand Mode saves CPU/battery)
ENABLE_BACKGROUND_LOOP = os.environ.get("WORKTRACK_AUTO_POLL", "false").lower() == "true"

# Access Security PIN (Configurable via WORKTRACK_PIN env variable or modified here)
ACCESS_PIN = os.environ.get("WORKTRACK_PIN", "2026")

# Reports output directory
REPORTS_DIR = DATA_DIR / "reports"
REPORTS_DIR.mkdir(parents=True, exist_ok=True)
