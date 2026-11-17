import os
import sqlite3
import json
import subprocess
from datetime import datetime
from typing import List, Dict, Any, Optional
from worktrack.config import DB_PATH, DATA_DIR, ANTIGRAVITY_DB_PATH, GEMINI_API_KEY

def get_db_connection() -> sqlite3.Connection:
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn

def init_db():
    conn = get_db_connection()
    cursor = conn.cursor()

    # Tasks Table
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS tasks (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        task_date TEXT NOT NULL,
        project_name TEXT NOT NULL,
        title TEXT NOT NULL,
        description TEXT,
        category TEXT DEFAULT 'Development',
        status TEXT DEFAULT 'Completed',
        sources TEXT,
        is_manual INTEGER DEFAULT 0,
        is_edited INTEGER DEFAULT 0,
        is_approved INTEGER DEFAULT 0,
        is_archived INTEGER DEFAULT 0,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
    );
    """)

    # Index for fast lookup by date
    cursor.execute("CREATE INDEX IF NOT EXISTS idx_tasks_date ON tasks(task_date);")
    cursor.execute("CREATE INDEX IF NOT EXISTS idx_tasks_project ON tasks(project_name);")

    # Daily Reports Table
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS daily_reports (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        report_date TEXT UNIQUE NOT NULL,
        summary TEXT,
        highlights TEXT,
        status TEXT DEFAULT 'draft',
        stats TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
    );
    """)

    # Weekly Reports Table (Mon to Sat)
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS weekly_reports (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        week_start TEXT NOT NULL,
        week_end TEXT NOT NULL,
        summary TEXT,
        status TEXT DEFAULT 'draft',
        stats TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        UNIQUE(week_start, week_end)
    );
    """)

    # Project Configurations Table
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS projects_config (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT UNIQUE NOT NULL,
        path TEXT NOT NULL,
        is_active INTEGER DEFAULT 1,
        last_scanned TEXT
    );
    """)

    # Permissions and Settings Table
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS settings (
        key TEXT PRIMARY KEY,
        value TEXT
    );
    """)

    conn.commit()
    conn.close()

def upsert_task_from_sync(task_data: Dict[str, Any]) -> Optional[int]:
    """
    Saves an AI/collector discovered task.
    PROTECTS user edits: If a matching task has is_edited=1 or is_manual=1,
    the user's title, description and status are strictly preserved.
    """
    conn = get_db_connection()
    cursor = conn.cursor()
    now_iso = datetime.now().isoformat()

    task_date = task_data["task_date"]
    project_name = task_data["project_name"]
    title = task_data["title"]
    description = task_data.get("description", "")
    category = task_data.get("category", "Development")
    status = task_data.get("status", "Completed")
    sources = json.dumps(task_data.get("sources", {}))

    # Check if a task with similar title or identical sources exists on that date
    cursor.execute("""
        SELECT id, is_manual, is_edited, is_archived, title, description, status, sources
        FROM tasks
        WHERE task_date = ? AND project_name = ? AND (title = ? OR title LIKE ?)
        LIMIT 1
    """, (task_date, project_name, title, f"%{title[:25]}%"))
    existing = cursor.fetchone()

    if existing:
        task_id = existing["id"]
        # If user touched this task or archived it, preserve user changes
        if existing["is_manual"] or existing["is_edited"] or existing["is_archived"]:
            conn.close()
            return task_id
        else:
            cursor.execute("""
                UPDATE tasks
                SET title = ?, description = ?, category = ?, status = ?, sources = ?, updated_at = ?
                WHERE id = ?
            """, (title, description, category, status, sources, now_iso, task_id))
            conn.commit()
            conn.close()
            return task_id
    else:
        cursor.execute("""
            INSERT INTO tasks (
                task_date, project_name, title, description, category,
                status, sources, is_manual, is_edited, is_approved, is_archived,
                created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, 0, 0, 0, 0, ?, ?)
        """, (task_date, project_name, title, description, category, status, sources, now_iso, now_iso))
        task_id = cursor.lastrowid
        conn.commit()
        conn.close()
        return task_id

def is_task_permitted(task: Dict[str, Any], perms: Optional[Dict[str, Any]] = None) -> bool:
    """
    Evaluates whether a task complies with active system permissions.
    Always preserves manual/user-edited tasks (is_manual=1 or is_edited=1).
    """
    if perms is None:
        perms = get_system_permissions()

    # Always keep manual tasks or tasks edited by user
    if task.get("is_manual") or task.get("is_edited"):
        return True

    # If general permission is not granted, auto-synced tasks are not permitted
    if not perms.get("permission_granted", False):
        return False

    sources = task.get("sources") or {}
    source_type = sources.get("type", "")

    # Check source type permissions
    if source_type == "antigravity_conversation":
        if not perms.get("allow_antigravity", False):
            return False

    elif source_type == "git_commit":
        if not perms.get("allow_git", False):
            return False

    elif source_type in ["git_working_tree", "local_file_change"]:
        if not perms.get("allow_local_files", False):
            return False

    # Check monitored folders restriction for git and file activities
    monitored_folders = perms.get("monitored_folders") or []
    if source_type in ["git_commit", "git_working_tree", "local_file_change"]:
        if not monitored_folders:
            return False

        repo_path = sources.get("repo_path") or ""
        repo_name = sources.get("repo") or ""
        files = sources.get("files") or sources.get("files_changed") or sources.get("uncommitted_files") or []

        matches_folder = False
        for folder in monitored_folders:
            if not folder:
                continue
            folder_clean = os.path.abspath(os.path.expanduser(folder)).lower()
            if repo_path:
                rp_clean = os.path.abspath(os.path.expanduser(repo_path)).lower()
                if rp_clean.startswith(folder_clean) or folder_clean.startswith(rp_clean):
                    matches_folder = True
                    break
            folder_base = os.path.basename(folder_clean)
            if folder_base and (folder_base in repo_name.lower() or folder_base in task.get("project_name", "").lower()):
                matches_folder = True
                break
            for f in files:
                f_abs = os.path.abspath(f).lower()
                if f_abs.startswith(folder_clean) or folder_clean in f_abs:
                    matches_folder = True
                    break
            if matches_folder:
                break

        if not matches_folder:
            return False

    return True

def cleanup_unpermitted_tasks_for_date(date_str: str):
    """
    Cleans up auto-synced tasks for date_str that do not match active permissions.
    Preserves human-created and user-edited tasks unconditionally.
    """
    perms = get_system_permissions()
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT id, sources, is_manual, is_edited, project_name FROM tasks WHERE task_date = ?", (date_str,))
    rows = cursor.fetchall()
    to_delete = []
    for r in rows:
        d = dict(r)
        if d.get("sources"):
            try:
                d["sources"] = json.loads(d["sources"])
            except Exception:
                pass
        if not is_task_permitted(d, perms):
            to_delete.append(d["id"])

    if to_delete:
        cursor.execute(f"DELETE FROM tasks WHERE id IN ({','.join('?' for _ in to_delete)})", to_delete)
        conn.commit()
    conn.close()

def get_tasks_by_date(date_str: str, include_archived: bool = False, apply_permissions: bool = True) -> List[Dict[str, Any]]:
    conn = get_db_connection()
    cursor = conn.cursor()
    query = "SELECT * FROM tasks WHERE task_date = ?"
    params = [date_str]
    if not include_archived:
        query += " AND is_archived = 0"
    query += " ORDER BY project_name ASC, id ASC"

    cursor.execute(query, params)
    rows = cursor.fetchall()
    conn.close()

    perms = get_system_permissions() if apply_permissions else {}

    tasks = []
    for r in rows:
        d = dict(r)
        if d.get("sources"):
            try:
                d["sources"] = json.loads(d["sources"])
            except Exception:
                pass
        if not apply_permissions or is_task_permitted(d, perms):
            tasks.append(d)
    return tasks

def get_tasks_in_range(start_date: str, end_date: str, include_archived: bool = False, apply_permissions: bool = True) -> List[Dict[str, Any]]:
    conn = get_db_connection()
    cursor = conn.cursor()
    query = "SELECT * FROM tasks WHERE task_date >= ? AND task_date <= ?"
    params = [start_date, end_date]
    if not include_archived:
        query += " AND is_archived = 0"
    query += " ORDER BY task_date ASC, project_name ASC, id ASC"

    cursor.execute(query, params)
    rows = cursor.fetchall()
    conn.close()

    perms = get_system_permissions() if apply_permissions else {}

    tasks = []
    for r in rows:
        d = dict(r)
        if d.get("sources"):
            try:
                d["sources"] = json.loads(d["sources"])
            except Exception:
                pass
        if not apply_permissions or is_task_permitted(d, perms):
            tasks.append(d)
    return tasks

def update_task_user_edit(task_id: int, updates: Dict[str, Any]) -> bool:
    conn = get_db_connection()
    cursor = conn.cursor()
    now_iso = datetime.now().isoformat()

    allowed = ["title", "description", "status", "category", "project_name", "is_approved", "is_archived"]
    set_clauses = []
    values = []

    for k, v in updates.items():
        if k in allowed:
            set_clauses.append(f"{k} = ?")
            values.append(v)

    if not set_clauses:
        conn.close()
        return False

    set_clauses.append("is_edited = 1")
    set_clauses.append("updated_at = ?")
    values.append(now_iso)
    values.append(task_id)

    query = f"UPDATE tasks SET {', '.join(set_clauses)} WHERE id = ?"
    cursor.execute(query, values)
    conn.commit()
    conn.close()
    return True

def create_manual_task(task_data: Dict[str, Any]) -> int:
    conn = get_db_connection()
    cursor = conn.cursor()
    now_iso = datetime.now().isoformat()

    cursor.execute("""
        INSERT INTO tasks (
            task_date, project_name, title, description, category,
            status, sources, is_manual, is_edited, is_approved, is_archived,
            created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, 1, 1, 1, 0, ?, ?)
    """, (
        task_data["task_date"],
        task_data.get("project_name", "General"),
        task_data["title"],
        task_data.get("description", ""),
        task_data.get("category", "Development"),
        task_data.get("status", "Completed"),
        json.dumps(task_data.get("sources", {"type": "manual"})),
        now_iso, now_iso
    ))
    task_id = cursor.lastrowid
    conn.commit()
    conn.close()
    return task_id

def delete_or_archive_task(task_id: int, permanent: bool = False) -> bool:
    conn = get_db_connection()
    cursor = conn.cursor()
    if permanent:
        cursor.execute("DELETE FROM tasks WHERE id = ?", (task_id,))
    else:
        cursor.execute("UPDATE tasks SET is_archived = 1, updated_at = ? WHERE id = ?", (datetime.now().isoformat(), task_id))
    conn.commit()
    conn.close()
    return True

def save_daily_report(report_date: str, summary: str, highlights: str, stats: Dict[str, Any], status: str = "draft"):
    conn = get_db_connection()
    cursor = conn.cursor()
    now_iso = datetime.now().isoformat()
    stats_json = json.dumps(stats)

    cursor.execute("""
        INSERT INTO daily_reports (report_date, summary, highlights, status, stats, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(report_date) DO UPDATE SET
            summary = excluded.summary,
            highlights = excluded.highlights,
            status = excluded.status,
            stats = excluded.stats,
            updated_at = excluded.updated_at
    """, (report_date, summary, highlights, status, stats_json, now_iso, now_iso))
    conn.commit()
    conn.close()

def get_daily_report(report_date: str) -> Optional[Dict[str, Any]]:
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT * FROM daily_reports WHERE report_date = ?", (report_date,))
    row = cursor.fetchone()
    conn.close()
    if not row:
        return None
    d = dict(row)
    if d.get("stats"):
        try:
            d["stats"] = json.loads(d["stats"])
        except Exception:
            pass
    return d

def save_weekly_report(week_start: str, week_end: str, summary: str, stats: Dict[str, Any], status: str = "draft"):
    conn = get_db_connection()
    cursor = conn.cursor()
    now_iso = datetime.now().isoformat()
    stats_json = json.dumps(stats)

    cursor.execute("""
        INSERT INTO weekly_reports (week_start, week_end, summary, status, stats, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(week_start, week_end) DO UPDATE SET
            summary = excluded.summary,
            status = excluded.status,
            stats = excluded.stats,
            updated_at = excluded.updated_at
    """, (week_start, week_end, summary, status, stats_json, now_iso, now_iso))
    conn.commit()
    conn.close()

def get_weekly_report(week_start: str, week_end: str) -> Optional[Dict[str, Any]]:
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT * FROM weekly_reports WHERE week_start = ? AND week_end = ?", (week_start, week_end))
    row = cursor.fetchone()
    conn.close()
    if not row:
        return None
    d = dict(row)
    if d.get("stats"):
        try:
            d["stats"] = json.loads(d["stats"])
        except Exception:
            pass
    return d

def get_setting(key: str, default: Optional[str] = None) -> Optional[str]:
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT value FROM settings WHERE key = ?", (key,))
    row = cursor.fetchone()
    conn.close()
    if row:
        return row["value"]
    return default

def set_setting(key: str, value: str):
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value", (key, value))
    conn.commit()
    conn.close()

def detect_system_environment() -> Dict[str, Any]:
    """
    Detects local workstation environment without modifying any files.
    """
    detected_user = ""
    detected_email = ""
    try:
        detected_user = subprocess.getoutput("git config --get user.name").strip()
    except Exception:
        pass
    try:
        detected_email = subprocess.getoutput("git config --get user.email").strip()
    except Exception:
        pass

    antigravity_detected = os.path.exists(ANTIGRAVITY_DB_PATH)

    return {
        "antigravity_detected": antigravity_detected,
        "antigravity_path": str(ANTIGRAVITY_DB_PATH),
        "detected_git_name": detected_user,
        "detected_git_email": detected_email,
        "storage_dir": str(DATA_DIR),
        "db_path": str(DB_PATH),
        "gemini_api_configured": bool(GEMINI_API_KEY)
    }

def get_system_permissions() -> Dict[str, Any]:
    """
    Returns granular access permissions granted on this system.
    Defaults to all permissions DISABLED for a clean/new installation.
    """
    env_info = detect_system_environment()

    # Onboarding status: Default false for new installations
    onboarding_completed = get_setting("onboarding_completed", "false") == "true"
    permission_granted = get_setting("permission_granted", "false") == "true"

    # Data source permissions: Default false on fresh installation
    allow_antigravity = get_setting("allow_antigravity", "false") == "true"
    allow_git = get_setting("allow_git", "false") == "true"
    allow_local_files = get_setting("allow_local_files", "false") == "true"
    ai_consent = get_setting("ai_consent", "false") == "true"

    # Git author settings (default to detected git config if not set)
    author_name = get_setting("author_name", env_info["detected_git_name"])
    author_email = get_setting("author_email", env_info["detected_git_email"])

    folders_raw = get_setting("monitored_folders", None)
    if folders_raw is not None:
        try:
            monitored_folders = json.loads(folders_raw)
        except Exception:
            monitored_folders = []
    else:
        # Default empty on new installations! User must explicitly select folders.
        monitored_folders = []

    last_sync_time = get_setting("last_sync_time", "")

    return {
        "onboarding_completed": onboarding_completed,
        "permission_granted": permission_granted,
        "allow_antigravity": allow_antigravity,
        "allow_git": allow_git,
        "allow_local_files": allow_local_files,
        "ai_consent": ai_consent,
        "author_name": author_name,
        "author_email": author_email,
        "monitored_folders": monitored_folders,
        "last_sync_time": last_sync_time,
        "system_info": env_info
    }

def save_system_permissions(data: Dict[str, Any]):
    """
    Saves granular system access permissions and folder scopes.
    """
    set_setting("onboarding_completed", "true" if data.get("onboarding_completed", True) else "false")
    set_setting("permission_granted", "true" if data.get("permission_granted", True) else "false")
    set_setting("allow_antigravity", "true" if data.get("allow_antigravity", False) else "false")
    set_setting("allow_git", "true" if data.get("allow_git", False) else "false")
    set_setting("allow_local_files", "true" if data.get("allow_local_files", False) else "false")
    set_setting("ai_consent", "true" if data.get("ai_consent", False) else "false")

    if "author_name" in data:
        set_setting("author_name", str(data["author_name"]).strip())
    if "author_email" in data:
        set_setting("author_email", str(data["author_email"]).strip())
    if "monitored_folders" in data:
        set_setting("monitored_folders", json.dumps(data.get("monitored_folders", [])))

def reset_system_permissions():
    """
    Resets onboarding and system permissions so user is re-prompted.
    Preserves existing task history and human-edited notes.
    """
    set_setting("onboarding_completed", "false")
    set_setting("permission_granted", "false")
    set_setting("allow_antigravity", "false")
    set_setting("allow_git", "false")
    set_setting("allow_local_files", "false")
    set_setting("ai_consent", "false")

# Ensure tables are initialized on import
init_db()
