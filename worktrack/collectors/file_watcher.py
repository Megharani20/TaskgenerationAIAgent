import os
import time
from datetime import datetime
from pathlib import Path
from typing import List, Dict, Any

IGNORE_DIRS = {
    ".git", "node_modules", "venv", ".venv", "__pycache__",
    ".idea", ".vscode", "dist", "build", ".next", ".cache"
}

ALLOWED_EXTENSIONS = {
    ".py", ".js", ".ts", ".vue", ".html", ".css", ".json",
    ".sql", ".md", ".sh", ".yaml", ".yml", ".txt"
}

class LocalFileScanner:
    def __init__(self, watch_roots: List[str] = None, enabled: bool = False):
        self.watch_roots = watch_roots or []
        self.enabled = enabled

    def get_modified_files_for_date(self, target_date: str) -> List[Dict[str, Any]]:
        """
        Scans authorized watch roots for code files modified on target_date (YYYY-MM-DD).
        Strictly enforces that if enabled is False or watch_roots is empty,
        no filesystem traversal or inspection occurs.
        """
        if not self.enabled or not self.watch_roots:
            return []

        results = []
        for root in self.watch_roots:
            if not root or not os.path.exists(root):
                continue

            # Safety check: Never walk entire root / or home directory without specific target
            resolved_root = os.path.abspath(os.path.expanduser(root))
            if resolved_root in ["/", os.path.expanduser("~")]:
                continue

            for dirpath, dirnames, filenames in os.walk(resolved_root):
                # In-place filter out ignored directories
                dirnames[:] = [d for d in dirnames if d not in IGNORE_DIRS and not d.startswith(".")]

                for fname in filenames:
                    ext = os.path.splitext(fname)[1].lower()
                    if ext not in ALLOWED_EXTENSIONS:
                        continue

                    full_path = os.path.join(dirpath, fname)
                    try:
                        mtime = os.path.getmtime(full_path)
                        mdate = datetime.fromtimestamp(mtime).strftime("%Y-%m-%d")
                        if mdate == target_date:
                            rel = os.path.relpath(full_path, resolved_root)
                            results.append({
                                "file_name": fname,
                                "rel_path": rel,
                                "full_path": full_path,
                                "root": os.path.basename(resolved_root),
                                "modified_time": datetime.fromtimestamp(mtime).isoformat()
                            })
                    except Exception:
                        pass

        # Limit to top 50 to avoid clutter
        return results[:50]
