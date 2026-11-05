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
    cleanup_unpermitted_tasks_for_date
)

from worktrack.config import DEFAULT_SCAN_ROOTS

class WorkTrackRunner:
    def __init__(self, interval_minutes: int = 30):
        self.interval_seconds = interval_minutes * 60
        self.antigravity_collector = AntigravityCollector()
        self.git_tracker = GitTracker()
        self.file_scanner = LocalFileScanner(DEFAULT_SCAN_ROOTS)
        self.task_synthesizer = TaskSynthesizer()
        self.ai_client = AIClient()
        self._running = False
        self._thread: Optional[threading.Thread] = None

    def sync_date(self, target_date: str) -> dict:
        """
        Executes a complete collection and synthesis cycle for target_date.
        Respects user-granted permissions (Antigravity, Git, Files, custom folders).
        Upserts tasks safely without overwriting manual user edits.
        """
        from worktrack.database import get_system_permissions
        perms = get_system_permissions()

        # 1. Collect only with granted permissions
        convs = []
        if perms.get("allow_antigravity", True):
            convs = self.antigravity_collector.get_conversations_for_date(target_date)

        git_acts = []
        if perms.get("allow_git", True):
            author = perms.get("author_name")
            custom_roots = perms.get("monitored_folders") or None
            if author:
                self.git_tracker.authors = [author]
            if custom_roots:
                self.git_tracker.scan_roots = custom_roots
                self.git_tracker._cached_repos = None
            git_acts = self.git_tracker.get_activity_for_date(target_date)

        file_acts = []
        if perms.get("allow_local_files", True):
            custom_roots = perms.get("monitored_folders") or None
            if custom_roots:
                self.file_scanner.watch_roots = custom_roots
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
        ai_summary = self.ai_client.summarize_day(all_tasks, target_date)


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

        return {
            "date": target_date,
            "tasks_synced": synced_count,
            "total_tasks": len(all_tasks),
            "stats": stats
        }

    def prepare_saturday_weekly_report(self, reference_date: Optional[datetime] = None) -> dict:
        """
        Prepares a weekly report covering Monday to Saturday.
        If reference_date is not given, defaults to current date.
        """
        ref = reference_date or datetime.now()
        # Find Monday of this week
        # weekday(): Monday is 0, Saturday is 5, Sunday is 6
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
            f"Weekly accomplishment across {', '.join(projects)} for period {start_str} to {end_str}. "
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

                    # Check if today is Saturday (weekday == 5)
                    if datetime.now().weekday() == 5:
                        self.prepare_saturday_weekly_report()
                except Exception as e:
                    print(f"[WorkTrack Scheduler Error] {e}")

                # Sleep in short increments to allow graceful shutdown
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
