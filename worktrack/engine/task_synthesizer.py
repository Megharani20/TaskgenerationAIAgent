import re
import os
from typing import List, Dict, Any, Optional

class TaskSynthesizer:
    def __init__(self):
        pass

    def synthesize(
        self,
        date_str: str,
        conversations: List[Dict[str, Any]],
        git_activities: List[Dict[str, Any]],
        file_activities: List[Dict[str, Any]]
    ) -> List[Dict[str, Any]]:
        """
        Merges multi-source evidence into a structured, deduplicated list of tasks.
        """
        tasks = []

        # 1. Process Git Commits
        for git_act in git_activities:
            repo_name = git_act["repo_name"]
            project_label = self._clean_project_name(repo_name)

            for commit in git_act.get("commits", []):
                msg = commit["message"].strip()
                files = commit.get("files_changed", [])
                category = self._detect_category(msg)
                title = self._clean_title(msg)

                task = {
                    "task_date": date_str,
                    "project_name": project_label,
                    "title": title,
                    "description": f"Committed: '{msg}'. Files affected: {', '.join(files[:4]) if files else 'repo files'}.",
                    "category": category,
                    "status": "Completed",
                    "sources": {
                        "type": "git_commit",
                        "commit_hash": commit["hash"],
                        "repo": repo_name,
                        "repo_path": git_act.get("repo_path", ""),
                        "branch": git_act.get("branch", ""),
                        "is_pushed": git_act.get("is_pushed", True),
                        "files": files[:8]
                    }
                }
                tasks.append(task)

            # 2. Process Uncommitted Changes (In Progress)
            uncommitted = git_act.get("uncommitted_files", [])
            clean_files = [f.strip() for f in uncommitted if f.strip()]
            if clean_files:
                short_files = [os.path.basename(f) for f in clean_files[:5]]
                summary_topic = self._infer_topic_from_files(clean_files)

                task = {
                    "task_date": date_str,
                    "project_name": project_label,
                    "title": f"In-Progress: {summary_topic}",
                    "description": f"Active development with uncommitted modifications in: {', '.join(short_files)}",
                    "category": "Development",
                    "status": "In Progress",
                    "sources": {
                        "type": "git_working_tree",
                        "repo": repo_name,
                        "repo_path": git_act.get("repo_path", ""),
                        "branch": git_act.get("branch", ""),
                        "uncommitted_files": clean_files[:10]
                    }
                }
                tasks.append(task)

        # 3. Process Antigravity Conversations
        for conv in conversations:
            title = conv["title"].strip()
            preview = conv["preview"].strip()
            conv_project = self._clean_project_name(conv["project_name"])
            requests = conv.get("user_requests", [])
            actions = conv.get("actions_performed", [])
            files_touched = conv.get("files_touched", [])

            if not title or title.lower() == "untitled conversation":
                if requests and len(requests) > 0:
                    first_req = requests[0].split(".")[0].split("\n")[0]
                    title = first_req[:60].strip()
                elif files_touched:
                    title = f"Debugging & Updates in {', '.join(files_touched[:2])}"
                else:
                    title = f"Engineering Session in {conv_project}"

            # Check if this conversation closely matches an existing git task to merge
            matching_task = self._find_matching_task(tasks, title, requests)

            if matching_task:
                # Merge sources
                src = matching_task.get("sources", {})
                src["antigravity_conv_id"] = conv["conversation_id"]
                src["antigravity_title"] = title
                matching_task["sources"] = src
                # Enrich description
                if requests and len(requests) > 0:
                    matching_task["description"] += f" (Discussed in Antigravity: '{requests[0][:100]}...')"
            else:
                # New task from Antigravity session
                status = "Completed"
                if "error" in title.lower() or "issue" in title.lower() or "investigat" in title.lower():
                    status = "Investigated"
                elif "plan" in title.lower() or "structure" in title.lower():
                    status = "Completed"

                desc_parts = []
                if requests:
                    desc_parts.append(f"Prompt: {requests[0][:150]}")
                if actions:
                    desc_parts.append(f"Actions: {', '.join(actions[:3])}")
                if files_touched:
                    desc_parts.append(f"Files: {', '.join(files_touched[:4])}")

                task = {
                    "task_date": date_str,
                    "project_name": conv_project,
                    "title": self._clean_title(title),
                    "description": " | ".join(desc_parts) if desc_parts else preview[:200],
                    "category": self._detect_category(title),
                    "status": status,
                    "sources": {
                        "type": "antigravity_conversation",
                        "conversation_id": conv["conversation_id"],
                        "step_count": conv.get("step_count", 0),
                        "actions": actions[:5]
                    }
                }
                tasks.append(task)

        return tasks

    def _clean_project_name(self, raw_name: str) -> str:
        if not raw_name:
            return "General"
        raw_name = raw_name.replace("file://", "").strip("/")
        parts = raw_name.split("/")
        if len(parts) >= 2 and parts[-2].endswith("-bench"):
            bench = parts[-2].replace("-bench", "")
            app = parts[-1]
            return f"{bench.capitalize()} / {app.capitalize()}"
        elif len(parts) >= 1:
            name = parts[-1].replace("-bench", "").replace("-", " ")
            return name.title()
        return raw_name

    def _detect_category(self, text: str) -> str:
        text_lower = text.lower()
        if any(w in text_lower for w in ["fix", "bug", "error", "patch", "issue", "resolve"]):
            return "Bug Fix"
        if any(w in text_lower for w in ["merge", "pull request", "pr"]):
            return "Merge / Git"
        if any(w in text_lower for w in ["permission", "role", "config", "setting", "setup"]):
            return "Configuration"
        if any(w in text_lower for w in ["investigate", "analyze", "debug", "audit", "review"]):
            return "Investigation"
        if any(w in text_lower for w in ["refactor", "cleanup", "optimize"]):
            return "Refactoring"
        return "Development"

    def _clean_title(self, text: str) -> str:
        # Capitalize nicely and remove raw git prefix like 'feat:', 'fix:'
        cleaned = re.sub(r"^(feat|fix|chore|docs|refactor|test|style|perf)(\([^\)]+\))?:\s*", "", text, flags=re.I)
        cleaned = cleaned.strip()
        if len(cleaned) > 0:
            cleaned = cleaned[0].upper() + cleaned[1:]
        return cleaned

    def _infer_topic_from_files(self, files: List[str]) -> str:
        keywords = set()
        for f in files:
            base = os.path.basename(f).lower()
            name = os.path.splitext(base)[0]
            for part in re.split(r"[_.-]", name):
                if len(part) > 2 and part not in ["json", "txt", "lock", "min", "bundle"]:
                    keywords.add(part.capitalize())
        if keywords:
            return f"Updates in {', '.join(list(keywords)[:3])}"
        return "Work in progress changes"

    def _find_matching_task(self, tasks: List[Dict[str, Any]], title: str, requests: List[str]) -> Optional[Dict[str, Any]]:
        t_words = set(re.findall(r"\w{4,}", title.lower()))
        for req in requests:
            t_words.update(re.findall(r"\w{4,}", req.lower()))

        for task in tasks:
            task_words = set(re.findall(r"\w{4,}", task["title"].lower()))
            overlap = t_words.intersection(task_words)
            if len(overlap) >= 2:
                return task
        return None
