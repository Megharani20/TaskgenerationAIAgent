# 🤖 WorkTrack AI — Your Personal AI Work Assistant

**WorkTrack AI** is an intelligent, local background agent for Ubuntu Linux that automatically tracks what you worked on throughout the day across your computer and generates professional daily and weekly task reports — without requiring you to manually fill in task logs.

---

## 🌟 Key Features

1. **🧠 Antigravity Chat History Reader**
   - Safely reads your Antigravity conversation sessions in read-only mode from `~/.gemini/antigravity/conversation_summaries.db`.
   - Analyzes prompts, problem descriptions, debugging tasks, and architecture plans.
   - Extracts discussed files and tools used.

2. **⚡ On-Demand "Generate Tasks" (No Background Battery/CPU Drain)**
   - The agent does **NOT** need to run in a continuous loop all day.
   - Simply click the **"⚡ Generate Tasks"** button whenever you want an update (or at the end of the day).
   - The agent immediately inspects everything that happened on your PC **up to that exact minute of the day** and refreshes your task list with full statuses.

3. **🐙 Git & GitHub Activity Tracker**
   - Automatically scans repositories across your system (such as `peoplehims-bench`, `HMSlocal-bench`, `holla-bench`, and standalone projects).
   - Extracts your daily commits, commit messages, modified files, branch names, and push statuses.
   - Detects uncommitted active working tree modifications for real-time `In Progress` tracking.

3. **🛡️ Human-in-the-Loop Task Protection**
   - You can review and update any task (title, description, status, project).
   - **Guaranteed edit preservation**: Once you modify or add a task manually, it is locked with `is_edited=1` or `is_manual=1`. Future AI background scans will **never overwrite or discard your edits**.

4. **📅 Saturday Weekly Reports**
   - Automatically compiles Monday to Saturday weekly progress reports every Saturday.
   - Summarizes accomplishments across all projects with full statistics.

5. **📊 Multiple Export Formats**
   - **Executive Excel (.xlsx)**: Professionally styled spreadsheet with status colors, metrics, and project breakdown.
   - **Print-Ready PDF / HTML**: Clean document layout ready to print or save as PDF.
   - **Slack / Teams Markdown**: Copyable formatted markdown ready to paste into team chat or email.

---

## 🚀 Quick Start

### 1. Launch the Agent & Dashboard
From the project folder:
```bash
./start_worktrack.sh
```
Or with python directly:
```bash
./venv/bin/python3 main.py run
```

Then open your browser to:
👉 **[http://127.0.0.1:8765](http://127.0.0.1:8765)**

---

## 💻 Command Line Interface (CLI)

You can also use WorkTrack AI directly from the terminal:

### Sync PC Activity on Demand:
```bash
./venv/bin/python3 main.py sync
```
To sync a specific historical date:
```bash
./venv/bin/python3 main.py sync --date 2026-10-31
```

### View Daily Report in Terminal:
```bash
./venv/bin/python3 main.py report daily
```

### View Saturday Weekly Report in Terminal:
```bash
./venv/bin/python3 main.py report weekly
```

---

## 📂 Architecture Overview

```
hopeful-galileo/
├── worktrack/
│   ├── collectors/
│   │   ├── antigravity.py      # Read-only Antigravity conversation & transcript parser
│   │   ├── git_tracker.py      # Git commits, push status & uncommitted changes detector
│   │   └── file_watcher.py     # Local modified code files scanner
│   ├── engine/
│   │   ├── task_synthesizer.py # Cross-source correlation & task classification engine
│   │   └── ai_client.py        # Executive summary generator (smart offline NLP + optional Gemini API)
│   ├── reports/
│   │   ├── excel_generator.py  # Styled Excel (.xlsx) workbook generator
│   │   ├── pdf_generator.py    # Print-ready styled HTML/PDF generator
│   │   └── markdown_generator.py # Formatted Slack/Teams/Email markdown generator
│   ├── scheduler/
│   │   └── runner.py           # Background sync loop & Saturday weekly trigger
│   ├── database.py             # SQLite repository preserving manual edits
│   ├── server.py               # FastAPI REST API backend
│   └── static/                 # Vue 3 modern task management dashboard
├── main.py                     # Unified CLI entrypoint
├── start_worktrack.sh          # One-click launcher script
└── data/
    ├── worktrack.db            # Local SQLite database
    └── reports/                # Exported reports (.xlsx, .html)
```

---

## 🔒 Privacy & Safety Guarantee
- All database connections to Antigravity use SQLite read-only mode (`mode=ro`). Antigravity data is never written to or modified.
- All code processing stays 100% local on your computer.
- No source code is uploaded to any external server.
