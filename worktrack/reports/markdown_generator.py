from datetime import datetime
from typing import Dict, Any, List

class MarkdownReportGenerator:
    def generate(self, report_data: Dict[str, Any]) -> str:
        title = report_data.get("title", "Daily Work Report")
        period = report_data.get("period", "")
        summary = report_data.get("summary", "")
        tasks = report_data.get("tasks", [])

        # Stats
        total = len(tasks)
        completed = sum(1 for t in tasks if t.get("status") == "Completed")
        in_prog = sum(1 for t in tasks if t.get("status") == "In Progress")
        investigated = sum(1 for t in tasks if t.get("status") == "Investigated")

        lines = [
            f"# 📋 {title}",
            f"**Period:** {period}  ",
            f"**Generated:** {datetime.now().strftime('%Y-%m-%d %H:%M')}  ",
            "",
            "## 📊 Metrics",
            f"- **Total Tasks:** {total}",
            f"- **Completed:** {completed} ✅",
            f"- **In Progress:** {in_prog} ⏳",
            f"- **Investigated / Debugged:** {investigated} 🔍",
            "",
            "## 📝 Executive Summary",
            f"{summary}",
            "",
            "## 🛠 Detailed Tasks by Project",
            ""
        ]

        # Group tasks by project
        projects = {}
        for t in tasks:
            p = t.get("project_name", "General")
            projects.setdefault(p, []).append(t)

        for proj, proj_tasks in projects.items():
            lines.append(f"### 📂 Project: {proj}")
            for t in proj_tasks:
                status_icon = "✅" if t.get("status") == "Completed" else ("⏳" if t.get("status") == "In Progress" else "🔍")
                lines.append(f"- **[{t.get('status')}]** {t.get('title')} {status_icon}")
                if t.get("description"):
                    lines.append(f"  - *Details:* {t.get('description')}")
                src = t.get("sources", {})
                if isinstance(src, dict) and src.get("commit_hash"):
                    lines.append(f"  - *Commit:* `{src.get('commit_hash')}` ({src.get('repo', '')})")
            lines.append("")

        return "\n".join(lines)
