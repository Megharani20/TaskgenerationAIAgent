import os
import platform
from pathlib import Path

# Base Directory of Project Code
BASE_DIR = Path(__file__).resolve().parent.parent

def get_user_data_dir() -> Path:
    """
    Returns the OS-specific application data directory for WorkTrack:
    - Linux: ~/.local/share/worktrack/ (or $XDG_DATA_HOME/worktrack)
    - Windows: %LOCALAPPDATA%/WorkTrack/
    - macOS: ~/Library/Application Support/WorkTrack/
    """
    env_override = os.environ.get("WORKTRACK_DATA_DIR")
    if env_override:
        p = Path(env_override).expanduser().resolve()
        p.mkdir(parents=True, exist_ok=True)
        return p

    system = platform.system()
    if system == "Windows":
        local_app_data = os.environ.get("LOCALAPPDATA")
        if local_app_data:
            base = Path(local_app_data)
        else:
            base = Path.home() / "AppData" / "Local"
        data_dir = base / "WorkTrack"
    elif system == "Darwin":
        data_dir = Path.home() / "Library" / "Application Support" / "WorkTrack"
    else:
        # Linux / Unix / standard XDG
        xdg_data_home = os.environ.get("XDG_DATA_HOME")
        if xdg_data_home:
            base = Path(xdg_data_home)
        else:
            base = Path.home() / ".local" / "share"
        data_dir = base / "worktrack"

    data_dir.mkdir(parents=True, exist_ok=True)
    return data_dir

# User Data and Database Directory
DATA_DIR = get_user_data_dir()
DB_PATH = DATA_DIR / "worktrack.db"

# Reports output directory
REPORTS_DIR = DATA_DIR / "reports"
REPORTS_DIR.mkdir(parents=True, exist_ok=True)

# Antigravity Paths
ANTIGRAVITY_BASE = Path(os.path.expanduser("~/.gemini/antigravity"))
ANTIGRAVITY_DB_PATH = ANTIGRAVITY_BASE / "conversation_summaries.db"
ANTIGRAVITY_BRAIN_DIR = ANTIGRAVITY_BASE / "brain"

# Git Scan Roots - default empty. WorkTrack only scans folders explicitly chosen by the user!
DEFAULT_SCAN_ROOTS = []

# Monitored Project Folders - initialized empty on new installations
DEFAULT_MONITORED_FOLDERS = []

# Git user filters - initialized empty on new installations
DEFAULT_GIT_AUTHORS = []

# LLM / AI Configuration
GEMINI_API_KEY = os.environ.get("GEMINI_API_KEY", "")
LLM_PROVIDER = os.environ.get("WORKTRACK_LLM_PROVIDER", "local_smart") # "local_smart" or "gemini"

# Server Configuration
SERVER_HOST = "127.0.0.1"
SERVER_PORT = 8765

# Background Polling: Default False (On-Demand Mode saves CPU/battery)
ENABLE_BACKGROUND_LOOP = os.environ.get("WORKTRACK_AUTO_POLL", "false").lower() == "true"

# Access Security PIN
ACCESS_PIN = os.environ.get("WORKTRACK_PIN", "2026")
