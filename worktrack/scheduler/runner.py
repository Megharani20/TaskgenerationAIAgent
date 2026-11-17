import time
import threading
from datetime import datetime, timedelta
from typing import Optional
from worktrack.collectors.antigravity import AntigravityCollector
from worktrack.collectors.git_tracker import GitTracker
from worktrack.collectors.file_watcher import LocalFileScanner
from worktrack.engine.task_synthesizer import TaskSynthesizer
from worktrack.engine.ai_client import AIClient
from worktrack.database import (
    upsert_task_from_sync,
    get_tasks_by_date,
    get_tasks_in_range,
    save_daily_report,
    save_weekly_report,
    cleanup_unpermitted_tasks_for_date,
    get_system_permissions,
    set_setting
)

class WorkTrackRunner:
    def __init__(self, interval_minutes: int = 30):
        self.interval_seconds = interval_minutes * 60
        self.antigravity_collector = AntigravityCollector(enabled=False)
        self.git_tracker = GitTracker(scan_roots=[], authors=[], enabled=False)
        self.file_scanner = LocalFileScanner(watch_roots=[], enabled=False)
        self.task_synthesizer = TaskSynthesizer()
        self.ai_client = AIClient()
        self._running = False
        self._thread: Optional[threading.Thread] = None

    def sync_date(self, target_date: str) -> dict:
        """
        Executes a complete collection and synthesis cycle for target_date.
        Strictly enforces backend permissions on every run:
        - If permission is not granted, stops immediately with 0 scanning.
        - If a source is disabled, its collector is never invoked.
        - If no folders are chosen, never scans any repository or filesystem.
        - Preserves human-created and human-edited tasks unconditionally.
        """
        perms = get_system_permissions()

        # Backend Permission Gate Check
        if not perms.get("permission_granted", False):
            all_tasks = get_tasks_by_date(target_date)
            return {
                "date": target_date,
                "tasks_synced": 0,
                "total_tasks": len(all_tasks),
                "message": "Scan skipped: System read permissions have not been granted.",
                "stats": {
                    "total_tasks": len(all_tasks),
                    "completed": sum(1 for t in all_tasks if t.get("status") == "Completed"),
                    "in_progress": sum(1 for t in all_tasks if t.get("status") == "In Progress"),
                    "investigated": sum(1 for t in all_tasks if t.get("status") == "Investigated")
                }
            }

        monitored_folders = perms.get("monitored_folders") or []

        # 1. Collect only from explicitly granted sources
        convs = []
        allow_antigravity = perms.get("allow_antigravity", False)
        self.antigravity_collector.enabled = allow_antigravity
        if allow_antigravity:
            convs = self.antigravity_collector.get_conversations_for_date(target_date)

        git_acts = []
        allow_git = perms.get("allow_git", False)
        self.git_tracker.enabled = allow_git and len(monitored_folders) > 0
        if self.git_tracker.enabled:
            authors = []
            author_name = perms.get("author_name")
            author_email = perms.get("author_email")
            if author_name:
                authors.append(author_name)
            if author_email:
                authors.append(author_email)
            self.git_tracker.authors = authors
            self.git_tracker.scan_roots = monitored_folders
            self.git_tracker._cached_repos = None
            git_acts = self.git_tracker.get_activity_for_date(target_date)

        file_acts = []
        allow_files = perms.get("allow_local_files", False)
        self.file_scanner.enabled = allow_files and len(monitored_folders) > 0
        if self.file_scanner.enabled:
            self.file_scanner.watch_roots = monitored_folders
            file_acts = self.file_scanner.get_modified_files_for_date(target_date)

        # 2. Synthesize
        raw_tasks = self.task_synthesizer.synthesize(target_date, convs, git_acts, file_acts)

        # 3. Clean up any previous tasks that are no longer permitted
        cleanup_unpermitted_tasks_for_date(target_date)

        # 4. Upsert fresh permitted tasks into database
        synced_count = 0
        for task in raw_tasks:
            upsert_task_from_sync(task)
            synced_count += 1

        # 5. Generate or update Draft Daily Report based strictly on permitted tasks
        all_tasks = get_tasks_by_date(target_date)
        ai_consent = perms.get("ai_consent", False)
        ai_summary = self.ai_client.summarize_day(all_tasks, target_date, ai_consent=ai_consent)

        stats = {
            "total_tasks": len(all_tasks),
            "completed": sum(1 for t in all_tasks if t.get("status") == "Completed"),
            "in_progress": sum(1 for t in all_tasks if t.get("status") == "In Progress"),
            "investigated": sum(1 for t in all_tasks if t.get("status") == "Investigated"),
            "conversations_detected": len(convs),
            "git_repos_touched": len(git_acts),
        }

        save_daily_report(
            report_date=target_date,
            summary=ai_summary["summary"],
            highlights=ai_summary["highlights"],
            stats=stats,
            status="draft"
        )

        # Record synchronization time
        now_iso = datetime.now().isoformat()
        set_setting("last_sync_time", now_iso)

        return {
            "date": target_date,
            "tasks_synced": synced_count,
            "total_tasks": len(all_tasks),
            "stats": stats,
            "last_sync_time": now_iso
        }

    def prepare_saturday_weekly_report(self, reference_date: Optional[datetime] = None) -> dict:
        """
        Prepares a weekly report covering Monday to Saturday.
        If reference_date is not given, defaults to current date.
        """
        ref = reference_date or datetime.now()
        monday = ref - timedelta(days=ref.weekday())
        saturday = monday + timedelta(days=5)

        start_str = monday.strftime("%Y-%m-%d")
        end_str = saturday.strftime("%Y-%m-%d")

        tasks = get_tasks_in_range(start_str, end_str)

        completed = sum(1 for t in tasks if t.get("status") == "Completed")
        in_prog = sum(1 for t in tasks if t.get("status") == "In Progress")
        investigated = sum(1 for t in tasks if t.get("status") == "Investigated")

        projects = set(t.get("project_name", "General") for t in tasks)

        summary = (
            f"Weekly accomplishment across {', '.join(projects) if projects else 'projects'} for period {start_str} to {end_str}. "
            f"Total tasks: {len(tasks)} ({completed} completed, {in_prog} in progress, {investigated} investigated)."
        )

        stats = {
            "total_tasks": len(tasks),
            "completed": completed,
            "in_progress": in_prog,
            "investigated": investigated,
            "projects_count": len(projects)
        }

        save_weekly_report(
            week_start=start_str,
            week_end=end_str,
            summary=summary,
            stats=stats,
            status="draft"
        )

        return {
            "week_start": start_str,
            "week_end": end_str,
            "total_tasks": len(tasks),
            "stats": stats
        }

    def start_background_loop(self):
        if self._running:
            return
        self._running = True

        def _loop():
            while self._running:
                try:
                    today = datetime.now().strftime("%Y-%m-%d")
                    self.sync_date(today)

                    if datetime.now().weekday() == 5:
                        self.prepare_saturday_weekly_report()
                except Exception as e:
                    print(f"[WorkTrack Scheduler Error] {e}")

                for _ in range(self.interval_seconds):
                    if not self._running:
                        break
                    time.sleep(1)

        self._thread = threading.Thread(target=_loop, daemon=True)
        self._thread.start()

    def stop_background_loop(self):
        self._running = False
        if self._thread:
            self._thread.join(timeout=3)
