import os
import subprocess
from datetime import datetime
from typing import List, Dict, Any, Optional
from worktrack.config import DEFAULT_SCAN_ROOTS, DEFAULT_GIT_AUTHORS

class GitTracker:
    def __init__(self, scan_roots: List[str] = None, authors: List[str] = None, enabled: bool = False):
        self.scan_roots = scan_roots if scan_roots is not None else DEFAULT_SCAN_ROOTS
        self.authors = authors if authors is not None else DEFAULT_GIT_AUTHORS
        self.enabled = enabled
        self._cached_repos: Optional[List[Dict[str, str]]] = None

    def discover_repositories(self, force_refresh: bool = False) -> List[Dict[str, str]]:
        # Strictly enforce: if git access is disabled or no folders are authorized, do not scan anything!
        if not self.enabled or not self.scan_roots:
            return []

        if self._cached_repos and not force_refresh:
            return self._cached_repos

        found = []
        seen_paths = set()

        def check_repo(path: str, name: str):
            if path in seen_paths or not os.path.isdir(path):
                return
            git_dir = os.path.join(path, ".git")
            if os.path.exists(git_dir):
                seen_paths.add(path)
                found.append({
                    "name": name,
                    "path": path,
                    "type": "standalone"
                })
            # Also check if it's a bench folder containing apps/*
            apps_dir = os.path.join(path, "apps")
            if os.path.exists(apps_dir) and os.path.isdir(apps_dir):
                try:
                    for app_entry in os.scandir(apps_dir):
                        if app_entry.is_dir() and not app_entry.name.startswith("."):
                            app_git = os.path.join(app_entry.path, ".git")
                            if os.path.exists(app_git) and app_entry.path not in seen_paths:
                                seen_paths.add(app_entry.path)
                                found.append({
                                    "name": f"{name}/{app_entry.name}",
                                    "path": app_entry.path,
                                    "type": "bench_app"
                                })
                except Exception:
                    pass

        for root in self.scan_roots:
            if not root or not os.path.exists(root):
                continue
            # 1. Check if root itself is a repo or bench
            check_repo(root, os.path.basename(root) or root)

            # 2. Check direct children
            try:
                for entry in os.scandir(root):
                    if not entry.is_dir() or entry.name.startswith("."):
                        continue
                    check_repo(entry.path, entry.name)
            except Exception:
                pass

        self._cached_repos = found
        return found

    def get_activity_for_date(self, target_date: str) -> List[Dict[str, Any]]:
        """
        Scans all authorized repositories for commits and uncommitted changes on target_date.
        Never executes any git command if enabled is False or scan_roots is empty.
        """
        if not self.enabled or not self.scan_roots:
            return []

        repos = self.discover_repositories()
        results = []

        since_str = f"{target_date} 00:00:00"
        until_str = f"{target_date} 23:59:59"

        for repo in repos:
            repo_path = repo["path"]
            repo_name = repo["name"]

            # 1. Fetch commits on this date
            commits = self._get_commits(repo_path, since_str, until_str)

            # 2. Check uncommitted changes if target_date is today
            today_str = datetime.now().strftime("%Y-%m-%d")
            uncommitted = []
            if target_date == today_str:
                uncommitted = self._get_uncommitted_changes(repo_path, target_date)

            # 3. Check active branch and push status
            branch_info = self._get_branch_info(repo_path)

            if commits or uncommitted:
                results.append({
                    "repo_name": repo_name,
                    "repo_path": repo_path,
                    "branch": branch_info.get("branch", "unknown"),
                    "is_pushed": branch_info.get("is_pushed", True),
                    "commits": commits,
                    "uncommitted_files": uncommitted,
                })

        return results

    def _get_commits(self, repo_path: str, since: str, until: str) -> List[Dict[str, Any]]:
        if not self.enabled:
            return []
        commits = []
        try:
            cmd = [
                "git", "-C", repo_path, "log",
                f"--since={since}", f"--until={until}",
                "--pretty=format:COMMIT_START%n%H%n%an%n%ae%n%ad%n%s",
                "--date=iso"
            ]
            res = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True, timeout=10)
            if res.returncode != 0 or not res.stdout.strip():
                return []

            raw_chunks = res.stdout.split("COMMIT_START\n")
            for chunk in raw_chunks:
                chunk = chunk.strip()
                if not chunk:
                    continue
                lines = chunk.split("\n", 4)
                if len(lines) >= 5:
                    chash, author, email, adate, subject = lines[0], lines[1], lines[2], lines[3], lines[4]
                    
                    # Check author match
                    author_match = True
                    if self.authors and any(a.strip() for a in self.authors):
                        author_match = False
                        c_author_clean = "".join(author.lower().split())
                        c_email_clean = email.lower()
                        for a in self.authors:
                            a_clean = "".join(a.lower().split())
                            if not a_clean:
                                continue
                            if (a_clean in c_author_clean or 
                                c_author_clean in a_clean or 
                                a.lower() in author.lower() or 
                                a.lower() in c_email_clean or
                                any(part in author.lower() for part in a.lower().split() if len(part) >= 3)):
                                author_match = True
                                break

                    if author_match:
                        files = self._get_commit_files(repo_path, chash)
                        commits.append({
                            "hash": chash[:8],
                            "full_hash": chash,
                            "author": author,
                            "date": adate,
                            "message": subject,
                            "files_changed": files,
                            "repo_path": repo_path
                        })

        except Exception:
            pass
        return commits

    def _get_commit_files(self, repo_path: str, commit_hash: str) -> List[str]:
        if not self.enabled:
            return []
        try:
            res = subprocess.run(
                ["git", "-C", repo_path, "diff-tree", "--no-commit-id", "--name-only", "-r", commit_hash],
                stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True, timeout=5
            )
            if res.returncode == 0:
                return [line.strip() for line in res.stdout.split("\n") if line.strip()]
        except Exception:
            pass
        return []

    def _get_uncommitted_changes(self, repo_path: str, target_date: str) -> List[str]:
        if not self.enabled:
            return []
        try:
            res = subprocess.run(
                ["git", "-C", repo_path, "status", "--porcelain"],
                stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True, timeout=5
            )
            if res.returncode == 0 and res.stdout.strip():
                today_files = []
                for line in res.stdout.strip().split("\n"):
                    if len(line) > 3:
                        filepath = line[3:].strip()
                        if " -> " in filepath:
                            filepath = filepath.split(" -> ")[-1].strip()
                        full_fpath = os.path.join(repo_path, filepath)
                        try:
                            mtime = os.path.getmtime(full_fpath)
                            mdate = datetime.fromtimestamp(mtime).strftime("%Y-%m-%d")
                            if mdate == target_date:
                                today_files.append(filepath)
                        except Exception:
                            pass
                return today_files
        except Exception:
            pass
        return []

    def _get_branch_info(self, repo_path: str) -> Dict[str, Any]:
        if not self.enabled:
            return {"branch": "main", "is_pushed": True}
        info = {"branch": "main", "is_pushed": True}
        try:
            branch_res = subprocess.run(
                ["git", "-C", repo_path, "rev-parse", "--abbrev-ref", "HEAD"],
                stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True, timeout=5
            )
            if branch_res.returncode == 0:
                info["branch"] = branch_res.stdout.strip()

            status_res = subprocess.run(
                ["git", "-C", repo_path, "status", "-sb"],
                stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True, timeout=5
            )
            if status_res.returncode == 0:
                first_line = status_res.stdout.split("\n")[0]
                if "ahead" in first_line:
                    info["is_pushed"] = False
        except Exception:
            pass
        return info
