import os
from datetime import datetime
from typing import Dict, Any

class HTMLReportGenerator:
    def generate(self, report_data: Dict[str, Any], output_path: str) -> str:
        title = report_data.get("title", "Work Report")
        period = report_data.get("period", "")
        summary = report_data.get("summary", "")
        tasks = report_data.get("tasks", [])

        total = len(tasks)
        completed = sum(1 for t in tasks if t.get("status") == "Completed")
        in_prog = sum(1 for t in tasks if t.get("status") == "In Progress")
        investigated = sum(1 for t in tasks if t.get("status") == "Investigated")

        projects = {}
        for t in tasks:
            p = t.get("project_name", "General")
            projects.setdefault(p, []).append(t)

        project_sections = ""
        for proj, proj_tasks in projects.items():
            task_rows = ""
            for idx, t in enumerate(proj_tasks, 1):
                status = t.get("status", "Completed")
                badge_class = {
                    "Completed": "bg-emerald-100 text-emerald-800 border-emerald-300",
                    "In Progress": "bg-blue-100 text-blue-800 border-blue-300",
                    "Investigated": "bg-amber-100 text-amber-800 border-amber-300",
                    "Pending": "bg-gray-100 text-gray-800 border-gray-300"
                }.get(status, "bg-gray-100 text-gray-800 border-gray-300")

                src = t.get("sources", {})
                src_info = ""
                if isinstance(src, dict):
                    if src.get("commit_hash"):
                        src_info = f"<span class='text-xs text-gray-500'>Git commit: <code>{src.get('commit_hash')}</code></span>"
                    elif src.get("conversation_id"):
                        src_info = "<span class='text-xs text-indigo-600'>Antigravity Session</span>"
                    elif src.get("type") == "git_working_tree":
                        src_info = "<span class='text-xs text-blue-600'>Working Tree Code Changes</span>"

                task_rows += f"""
                <tr class="border-b border-gray-100 hover:bg-gray-50/50">
                    <td class="py-3 px-4 font-medium text-gray-900 w-1/3">
                        {t.get('title')}
                        <div>{src_info}</div>
                    </td>
                    <td class="py-3 px-4 text-sm text-gray-600 w-5/12">{t.get('description', '')}</td>
                    <td class="py-3 px-4 text-sm text-gray-500 w-1/12">{t.get('category', 'Dev')}</td>
                    <td class="py-3 px-4 w-1/6">
                        <span class="inline-block px-2.5 py-0.5 text-xs font-semibold rounded-full border {badge_class}">
                            {status}
                        </span>
                    </td>
                </tr>
                """

            project_sections += f"""
            <div class="mb-8 bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
                <div class="bg-gray-50/80 px-5 py-3 border-b border-gray-200 flex items-center justify-between">
                    <h3 class="font-bold text-gray-800 text-base flex items-center gap-2">
                        <span class="w-2.5 h-2.5 rounded-full bg-indigo-600"></span>
                        Project: {proj}
                    </h3>
                    <span class="text-xs text-gray-500 font-medium">{len(proj_tasks)} tasks</span>
                </div>
                <div class="overflow-x-auto">
                    <table class="w-full text-left border-collapse">
                        <thead>
                            <tr class="bg-gray-50/40 text-xs font-semibold text-gray-500 uppercase border-b border-gray-200">
                                <th class="py-2.5 px-4">Task</th>
                                <th class="py-2.5 px-4">Description</th>
                                <th class="py-2.5 px-4">Category</th>
                                <th class="py-2.5 px-4">Status</th>
                            </tr>
                        </thead>
                        <tbody>
                            {task_rows}
                        </tbody>
                    </table>
                </div>
            </div>
            """

        html_content = f"""<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <title>{title} - {period}</title>
    <script src="https://cdn.tailwindcss.com"></script>
    <style>
        @media print {{
            body {{ background: #fff !important; font-size: 12pt; }}
            .no-print {{ display: none !important; }}
            .page-break {{ page-break-after: always; }}
            .shadow-sm, .shadow-md {{ box-shadow: none !important; }}
            .border {{ border-color: #e5e7eb !important; }}
        }}
    </style>
</head>
<body class="bg-slate-50 text-slate-800 p-8 min-h-screen">
    <div class="max-w-5xl mx-auto">
        <!-- Action Header -->
        <div class="no-print mb-6 flex justify-between items-center bg-white p-4 rounded-xl border border-gray-200 shadow-sm">
            <div class="text-sm text-gray-600">Print or Save as PDF via browser print (Ctrl+P / Cmd+P)</div>
            <button onclick="window.print()" class="px-4 py-2 bg-indigo-600 text-white rounded-lg text-sm font-semibold hover:bg-indigo-700 shadow-sm">
                🖨️ Print / Save PDF
            </button>
        </div>

        <!-- Document Header -->
        <div class="bg-gradient-to-r from-slate-900 to-indigo-950 text-white p-8 rounded-2xl shadow-md mb-8">
            <div class="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                <div>
                    <span class="inline-block px-3 py-1 bg-indigo-500/30 text-indigo-200 text-xs font-semibold rounded-full uppercase tracking-wider mb-2">WorkTrack AI</span>
                    <h1 class="text-3xl font-extrabold tracking-tight">{title}</h1>
                    <p class="text-slate-300 text-sm mt-1">Period: <span class="font-semibold text-white">{period}</span></p>
                </div>
                <div class="text-right text-xs text-slate-400">
                    <div>Generated: {datetime.now().strftime('%Y-%m-%d %H:%M')}</div>
                    <div>Host: Ubuntu Workstation</div>
                </div>
            </div>
        </div>

        <!-- Metrics Cards -->
        <div class="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
            <div class="bg-white p-5 rounded-xl border border-gray-200 shadow-sm">
                <div class="text-xs font-medium text-gray-500 uppercase tracking-wider">Total Tasks</div>
                <div class="text-3xl font-bold text-gray-900 mt-1">{total}</div>
            </div>
            <div class="bg-white p-5 rounded-xl border border-emerald-100 shadow-sm">
                <div class="text-xs font-medium text-emerald-600 uppercase tracking-wider">Completed</div>
                <div class="text-3xl font-bold text-emerald-700 mt-1">{completed}</div>
            </div>
            <div class="bg-white p-5 rounded-xl border border-blue-100 shadow-sm">
                <div class="text-xs font-medium text-blue-600 uppercase tracking-wider">In Progress</div>
                <div class="text-3xl font-bold text-blue-700 mt-1">{in_prog}</div>
            </div>
            <div class="bg-white p-5 rounded-xl border border-amber-100 shadow-sm">
                <div class="text-xs font-medium text-amber-600 uppercase tracking-wider">Investigated</div>
                <div class="text-3xl font-bold text-amber-700 mt-1">{investigated}</div>
            </div>
        </div>

        <!-- Executive Summary -->
        <div class="bg-white p-6 rounded-xl border border-gray-200 shadow-sm mb-8">
            <h2 class="text-lg font-bold text-gray-900 mb-2 flex items-center gap-2">
                <span>📝</span> Executive Summary
            </h2>
            <p class="text-gray-700 leading-relaxed text-sm whitespace-pre-line">{summary}</p>
        </div>

        <!-- Project Sections -->
        <div>
            {project_sections}
        </div>

        <!-- Footer -->
        <div class="mt-12 text-center text-xs text-gray-400 pb-8">
            WorkTrack AI • Automated Personal Work Assistant • Generated on Ubuntu Linux
        </div>
    </div>
</body>
</html>"""
        os.makedirs(os.path.dirname(output_path), exist_ok=True)
        with open(output_path, "w", encoding="utf-8") as f:
            f.write(html_content)
        return output_path
