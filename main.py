#!/usr/bin/env python3
import sys
import argparse
from datetime import datetime
import uvicorn
from worktrack.config import SERVER_HOST, SERVER_PORT
from worktrack.scheduler.runner import WorkTrackRunner
from worktrack.reports.markdown_generator import MarkdownReportGenerator
from worktrack.database import get_tasks_by_date, get_daily_report, get_tasks_in_range, get_weekly_report

def run_server():
    print(f"\n=======================================================")
    print(f"🚀 WorkTrack AI — Personal Work Assistant running!")
    print(f"🌐 Dashboard URL: http://{SERVER_HOST}:{SERVER_PORT}")
    print(f"=======================================================\n")
    uvicorn.run("worktrack.server:app", host=SERVER_HOST, port=SERVER_PORT, reload=False)

def run_sync(date_str: str = None):
    d = date_str or datetime.now().strftime("%Y-%m-%d")
    print(f"🔍 Scanning Antigravity & Git activity for {d}...")
    runner = WorkTrackRunner()
    result = runner.sync_date(d)
    print(f"✅ Sync complete! Extracted {result['tasks_synced']} tasks across PC.")
    print(f"📊 Summary: {result['stats']['total_tasks']} total ({result['stats']['completed']} completed, {result['stats']['in_progress']} in progress).")

def print_report(mode: str = "daily", date_str: str = None):
    gen = MarkdownReportGenerator()
    if mode == "daily":
        d = date_str or datetime.now().strftime("%Y-%m-%d")
        tasks = get_tasks_by_date(d)
        rep = get_daily_report(d)
        summary = rep["summary"] if rep else ""
        print(gen.generate({"title": "Daily Work Report", "period": d, "summary": summary, "tasks": tasks}))
    else:
        runner = WorkTrackRunner()
        res = runner.prepare_saturday_weekly_report()
        tasks = get_tasks_in_range(res["week_start"], res["week_end"])
        rep = get_weekly_report(res["week_start"], res["week_end"])
        summary = rep["summary"] if rep else ""
        print(gen.generate({
            "title": "Weekly Work Report (Monday - Saturday)",
            "period": f"{res['week_start']} to {res['week_end']}",
            "summary": summary,
            "tasks": tasks
        }))

def main():
    parser = argparse.ArgumentParser(description="WorkTrack AI — Automated Daily Work Tracker & Assistant")
    subparsers = parser.add_subparsers(dest="command")

    # run command
    run_parser = subparsers.add_parser("run", help="Start the WorkTrack AI server and interactive dashboard")

    # sync command
    sync_parser = subparsers.add_parser("sync", help="Run an on-demand scan of Antigravity & Git")
    sync_parser.add_argument("--date", type=str, default=None, help="Target date YYYY-MM-DD")

    # report command
    report_parser = subparsers.add_parser("report", help="Generate report in terminal")
    report_parser.add_argument("type", choices=["daily", "weekly"], help="Report type")
    report_parser.add_argument("--date", type=str, default=None, help="Target date YYYY-MM-DD (for daily)")

    args = parser.parse_args()

    if args.command == "sync":
        run_sync(args.date)
    elif args.command == "report":
        print_report(args.type, args.date)
    else:
        # Default action: run server
        run_server()

if __name__ == "__main__":
    main()
