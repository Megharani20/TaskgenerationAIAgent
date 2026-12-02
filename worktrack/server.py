import os
from datetime import datetime, timedelta
from typing import Optional, Dict, Any, List
from fastapi import FastAPI, HTTPException, Query, Response
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse, HTMLResponse
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

from worktrack.config import BASE_DIR, REPORTS_DIR, SERVER_HOST, SERVER_PORT, ENABLE_BACKGROUND_LOOP, ACCESS_PIN
from worktrack.database import (
    init_db,
    get_tasks_by_date,
    get_tasks_in_range,
    update_task_user_edit,
    create_manual_task,
    delete_or_archive_task,
    get_daily_report,
    save_daily_report,
    get_weekly_report,
    save_weekly_report,
    get_system_permissions,
    save_system_permissions,
    reset_system_permissions,
    cleanup_unpermitted_tasks_for_date
)

from worktrack.scheduler.runner import WorkTrackRunner
from worktrack.reports.excel_generator import ExcelReportGenerator
from worktrack.reports.markdown_generator import MarkdownReportGenerator
from worktrack.reports.pdf_generator import HTMLReportGenerator
from worktrack.octa_sync import parse_tasks_from_csv_text, parse_tasks_from_xlsx_b64, OctaClient

init_db()

app = FastAPI(title="WorkTrack AI", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

from fastapi.responses import JSONResponse
from starlette.requests import Request

@app.middleware("http")
async def require_auth_middleware(request: Request, call_next):
    # Allow public endpoints (index page, static assets, health, auth verify, permissions)
    path = request.url.path
    if (path in ["/", "/api/health", "/api/auth/verify", "/api/permissions", "/api/permissions/reset", "/api/permissions/cancel", "/api/permissions/system-info"] 
        or path.startswith("/static")):
        return await call_next(request)

    token = request.headers.get("X-Access-Token") or request.query_params.get("token")
    if token != "worktrack-session-auth":
        # Allow local requests without token
        client_host = request.client.host if request.client else ""
        if client_host in ["127.0.0.1", "localhost", "::1"]:
            return await call_next(request)
        return JSONResponse(status_code=401, content={"detail": "Unauthorized. Access passcode required."})

    return await call_next(request)


runner = WorkTrackRunner()

# Start background sync runner on app startup ONLY if auto-poll is enabled
@app.on_event("startup")
def startup_event():
    if ENABLE_BACKGROUND_LOOP:
        runner.start_background_loop()

@app.on_event("shutdown")
def shutdown_event():
    if ENABLE_BACKGROUND_LOOP:
        runner.stop_background_loop()

# Pydantic Models
class AuthVerifyRequest(BaseModel):
    pin: str

class TaskCreate(BaseModel):
    task_date: str
    project_name: str
    title: str
    description: Optional[str] = ""
    category: Optional[str] = "Development"
    status: Optional[str] = "Completed"

class TaskUpdate(BaseModel):
    title: Optional[str] = None
    description: Optional[str] = None
    status: Optional[str] = None
    category: Optional[str] = None
    project_name: Optional[str] = None
    is_approved: Optional[int] = None

class ReportSaveRequest(BaseModel):
    summary: str
    highlights: Optional[str] = ""
    status: Optional[str] = "approved"

@app.get("/api/health")
def health():
    return {"status": "ok", "time": datetime.now().isoformat()}

@app.post("/api/auth/verify")
def verify_access_pin(auth_in: AuthVerifyRequest):
    if auth_in.pin.strip() == ACCESS_PIN:
        return {"authenticated": True, "token": "worktrack-session-auth"}
    raise HTTPException(status_code=401, detail="Invalid access passcode. Please check or request permission.")

@app.get("/api/permissions")
def get_permissions():
    """
    Returns granular access permissions granted on this system.
    """
    return get_system_permissions()

class PermissionsUpdateRequest(BaseModel):
    onboarding_completed: Optional[bool] = True
    permission_granted: Optional[bool] = True
    allow_antigravity: Optional[bool] = False
    allow_git: Optional[bool] = False
    allow_local_files: Optional[bool] = False
    ai_consent: Optional[bool] = False
    author_name: Optional[str] = ""
    author_email: Optional[str] = ""
    monitored_folders: Optional[List[str]] = []

@app.post("/api/permissions")
def update_permissions(perms_in: PermissionsUpdateRequest):
    """
    Saves granular system access permissions and folder scopes.
    """
    save_system_permissions(perms_in.dict())
    today_str = datetime.now().strftime("%Y-%m-%d")
    cleanup_unpermitted_tasks_for_date(today_str)
    return {"message": "Permissions updated successfully", "permissions": get_system_permissions()}

@app.post("/api/permissions/reset")
def reset_permissions():
    """
    Resets system permissions and onboarding so user is re-prompted.
    """
    reset_system_permissions()
    return {"message": "Permissions reset successfully", "permissions": get_system_permissions()}

@app.post("/api/permissions/cancel")
def cancel_permissions():
    """
    Cancels setup wizard without scanning.
    """
    return {"message": "Setup cancelled. No scanning performed.", "permissions": get_system_permissions()}

@app.post("/api/sync")
def trigger_sync(target_date: Optional[str] = None):
    d = target_date or datetime.now().strftime("%Y-%m-%d")
    result = runner.sync_date(d)
    return {"message": f"Successfully synced activity for {d}", "result": result}

@app.post("/api/generate-tasks")
def generate_tasks_now(target_date: Optional[str] = None):
    """
    On-Demand Generator: Scans Antigravity chats, Git commits, and PC code changes
    up to the exact current minute of the day and returns fresh tasks with statuses.
    """
    d = target_date or datetime.now().strftime("%Y-%m-%d")
    now_time = datetime.now().strftime("%I:%M %p")
    result = runner.sync_date(d)
    tasks = get_tasks_by_date(d)
    report = get_daily_report(d)
    return {
        "message": f"Generated tasks successfully up to {now_time}",
        "date": d,
        "time": now_time,
        "tasks": tasks,
        "count": len(tasks),
        "report": report,
        "stats": result.get("stats", {})
    }

@app.get("/api/tasks")
def list_tasks(date: Optional[str] = None):
    d = date or datetime.now().strftime("%Y-%m-%d")
    tasks = get_tasks_by_date(d)
    return {"date": d, "tasks": tasks, "count": len(tasks)}

@app.post("/api/tasks")
def add_manual_task(task_in: TaskCreate):
    task_id = create_manual_task(task_in.dict())
    return {"message": "Task created successfully", "task_id": task_id}

@app.put("/api/tasks/{task_id}")
def update_task(task_id: int, updates: TaskUpdate):
    data = {k: v for k, v in updates.dict().items() if v is not None}
    if not data:
        raise HTTPException(status_code=400, detail="No fields provided to update")
    success = update_task_user_edit(task_id, data)
    if not success:
        raise HTTPException(status_code=404, detail="Task not found or update failed")
    return {"message": "Task updated and user modifications saved", "task_id": task_id}

@app.delete("/api/tasks/{task_id}")
def delete_task(task_id: int, permanent: bool = False):
    delete_or_archive_task(task_id, permanent=permanent)
    return {"message": "Task removed successfully"}

@app.get("/api/reports/daily")
def fetch_daily_report(date: Optional[str] = None):
    d = date or datetime.now().strftime("%Y-%m-%d")
    report = get_daily_report(d)
    tasks = get_tasks_by_date(d)

    perms = get_system_permissions()
    # Only run sync automatically if user has granted permissions and no report exists
    if not report and perms.get("permission_granted"):
        runner.sync_date(d)
        report = get_daily_report(d)
        tasks = get_tasks_by_date(d)

    return {
        "date": d,
        "report": report,
        "tasks": tasks,
        "permission_granted": perms.get("permission_granted", False)
    }


@app.post("/api/reports/daily")
def save_daily(report_in: ReportSaveRequest, date: Optional[str] = None):
    d = date or datetime.now().strftime("%Y-%m-%d")
    tasks = get_tasks_by_date(d)
    stats = {
        "total_tasks": len(tasks),
        "completed": sum(1 for t in tasks if t.get("status") == "Completed"),
        "in_progress": sum(1 for t in tasks if t.get("status") == "In Progress"),
        "investigated": sum(1 for t in tasks if t.get("status") == "Investigated"),
    }
    save_daily_report(d, report_in.summary, report_in.highlights or "", stats, status=report_in.status)
    return {"message": "Daily report saved successfully", "date": d}

@app.get("/api/reports/weekly")
def fetch_weekly_report(week_start: Optional[str] = None, week_end: Optional[str] = None):
    if not week_start or not week_end:
        now = datetime.now()
        monday = now - timedelta(days=now.weekday())
        saturday = monday + timedelta(days=5)
        week_start = monday.strftime("%Y-%m-%d")
        week_end = saturday.strftime("%Y-%m-%d")

    report = get_weekly_report(week_start, week_end)
    if not report:
        runner.prepare_saturday_weekly_report()
        report = get_weekly_report(week_start, week_end)

    tasks = get_tasks_in_range(week_start, week_end)
    return {
        "week_start": week_start,
        "week_end": week_end,
        "report": report,
        "tasks": tasks
    }

@app.post("/api/reports/weekly")
def save_weekly(report_in: ReportSaveRequest, week_start: str, week_end: str):
    tasks = get_tasks_in_range(week_start, week_end)
    stats = {
        "total_tasks": len(tasks),
        "completed": sum(1 for t in tasks if t.get("status") == "Completed"),
        "in_progress": sum(1 for t in tasks if t.get("status") == "In Progress"),
        "investigated": sum(1 for t in tasks if t.get("status") == "Investigated"),
    }
    save_weekly_report(week_start, week_end, report_in.summary, stats, status=report_in.status)
    return {"message": "Weekly report saved successfully"}

# Export Endpoints
@app.get("/api/export/excel")
def export_excel(type: str = "daily", date: Optional[str] = None, week_start: Optional[str] = None, week_end: Optional[str] = None):
    gen = ExcelReportGenerator()
    if type == "weekly":
        if not week_start or not week_end:
            now = datetime.now()
            monday = now - timedelta(days=now.weekday())
            saturday = monday + timedelta(days=5)
            week_start = monday.strftime("%Y-%m-%d")
            week_end = saturday.strftime("%Y-%m-%d")
        report = get_weekly_report(week_start, week_end)
        tasks = get_tasks_in_range(week_start, week_end)
        title = "Weekly Work Report (Mon - Sat)"
        period = f"{week_start} to {week_end}"
        filename = f"WorkTrack_Weekly_{week_start}_{week_end}.xlsx"
    else:
        d = date or datetime.now().strftime("%Y-%m-%d")
        report = get_daily_report(d)
        tasks = get_tasks_by_date(d)
        title = "Daily Work Report"
        period = d
        filename = f"WorkTrack_Daily_{d}.xlsx"

    summary_text = report["summary"] if report else "Daily tasks report"
    data = {
        "title": title,
        "period": period,
        "summary": summary_text,
        "tasks": tasks
    }
    out_file = str(REPORTS_DIR / filename)
    gen.generate(data, out_file)
    return FileResponse(out_file, filename=filename, media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")

@app.get("/api/export/markdown")
def export_markdown(type: str = "daily", date: Optional[str] = None, week_start: Optional[str] = None, week_end: Optional[str] = None):
    gen = MarkdownReportGenerator()
    if type == "weekly":
        if not week_start or not week_end:
            now = datetime.now()
            monday = now - timedelta(days=now.weekday())
            saturday = monday + timedelta(days=5)
            week_start = monday.strftime("%Y-%m-%d")
            week_end = saturday.strftime("%Y-%m-%d")
        report = get_weekly_report(week_start, week_end)
        tasks = get_tasks_in_range(week_start, week_end)
        title = "Weekly Work Report (Mon - Sat)"
        period = f"{week_start} to {week_end}"
    else:
        d = date or datetime.now().strftime("%Y-%m-%d")
        report = get_daily_report(d)
        tasks = get_tasks_by_date(d)
        title = "Daily Work Report"
        period = d

    summary_text = report["summary"] if report else "Daily tasks update"
    data = {
        "title": title,
        "period": period,
        "summary": summary_text,
        "tasks": tasks
    }
    md_content = gen.generate(data)
    return Response(content=md_content, media_type="text/markdown")

@app.get("/api/export/html", response_class=HTMLResponse)
def export_html(type: str = "daily", date: Optional[str] = None, week_start: Optional[str] = None, week_end: Optional[str] = None):
    gen = HTMLReportGenerator()
    if type == "weekly":
        if not week_start or not week_end:
            now = datetime.now()
            monday = now - timedelta(days=now.weekday())
            saturday = monday + timedelta(days=5)
            week_start = monday.strftime("%Y-%m-%d")
            week_end = saturday.strftime("%Y-%m-%d")
        report = get_weekly_report(week_start, week_end)
        tasks = get_tasks_in_range(week_start, week_end)
        title = "Weekly Work Report"
        period = f"{week_start} to {week_end}"
        filename = f"report_weekly_{week_start}_{week_end}.html"
    else:
        d = date or datetime.now().strftime("%Y-%m-%d")
        report = get_daily_report(d)
        tasks = get_tasks_by_date(d)
        title = "Daily Work Report"
        period = d
        filename = f"report_daily_{d}.html"

    summary_text = report["summary"] if report else "Daily tasks report"
    data = {
        "title": title,
        "period": period,
        "summary": summary_text,
        "tasks": tasks
    }
    out_file = str(REPORTS_DIR / filename)
    gen.generate(data, out_file)
    with open(out_file, "r", encoding="utf-8") as f:
        return f.read()

class OctaParseRequest(BaseModel):
    csv_text: Optional[str] = None
    xlsx_base64: Optional[str] = None
    start_date: Optional[str] = "2026-10-04"
    default_project: Optional[str] = "HMS"
    default_user: Optional[str] = "med@weassist.co.in"

class OctaTestRequest(BaseModel):
    base_url: str
    auth_mode: str = "token"
    api_key: Optional[str] = ""
    api_secret: Optional[str] = ""
    username: Optional[str] = ""
    password: Optional[str] = ""

class OctaSyncRequest(BaseModel):
    base_url: str
    auth_mode: str = "token"
    api_key: Optional[str] = ""
    api_secret: Optional[str] = ""
    username: Optional[str] = ""
    password: Optional[str] = ""
    dry_run: bool = True
    tasks: List[Dict[str, Any]]

@app.get("/api/octa/local-draft")
def get_octa_local_draft(
    start_date: str = "2026-10-04",
    default_project: str = "HMS",
    default_user: str = "med@weassist.co.in",
):
    draft_path = BASE_DIR / "data" / "octa_tasks_oct_nov.csv"
    if not draft_path.exists():
        raise HTTPException(status_code=404, detail="No local Octa CSV draft found. Upload an Excel or CSV file instead.")
    csv_text = draft_path.read_text(encoding="utf-8")
    return parse_tasks_from_csv_text(
        csv_text,
        start_date=start_date,
        default_project=default_project,
        default_user=default_user,
    )

@app.post("/api/octa/parse")
def parse_octa_tasks(req: OctaParseRequest):
    """
    Parses CSV text or base64-encoded XLSX workbook, filters by start_date,
    and classifies rows into official, mixed_cleaned, excluded_smartbiz, and excluded_personal.
    """
    if req.xlsx_base64:
        return parse_tasks_from_xlsx_b64(
            req.xlsx_base64,
            start_date=req.start_date or "2026-10-04",
            default_project=req.default_project or "HMS",
            default_user=req.default_user or "med@weassist.co.in",
        )
    if req.csv_text:
        return parse_tasks_from_csv_text(
            req.csv_text,
            start_date=req.start_date or "2026-10-04",
            default_project=req.default_project or "HMS",
            default_user=req.default_user or "med@weassist.co.in",
        )
    raise HTTPException(status_code=400, detail="Provide either csv_text or xlsx_base64.")

@app.post("/api/octa/test")
def test_octa_connection(req: OctaTestRequest):
    """
    Tests Octa (Frappe/ERPNext) authentication and inspects Task DocType fields & Projects.
    Credentials are never saved to disk.
    """
    try:
        client = OctaClient(
            base_url=req.base_url,
            auth_mode=req.auth_mode,
            api_key=req.api_key or "",
            api_secret=req.api_secret or "",
            username=req.username or "",
            password=req.password or "",
        )
        return client.test_connection()
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))

@app.post("/api/octa/sync")
def sync_octa_tasks(req: OctaSyncRequest):
    """
    Executes either a dry-run preview or actual Octa Task creation + ToDo closing + Completed update.
    Only processes tasks explicitly marked include=True.
    """
    selected = [t for t in req.tasks if t.get("include")]
    if not selected:
        raise HTTPException(status_code=400, detail="No tasks selected for Octa sync.")

    try:
        client = OctaClient(
            base_url=req.base_url,
            auth_mode=req.auth_mode,
            api_key=req.api_key or "",
            api_secret=req.api_secret or "",
            username=req.username or "",
            password=req.password or "",
        )
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Authentication failed: {str(e)}")

    results = []
    success_count = 0
    error_count = 0

    for t in selected:
        try:
            res = client.sync_task(t, dry_run=req.dry_run)
            results.append({"date": t.get("date"), "subject": t.get("subject"), "ok": True, **res})
            success_count += 1
        except Exception as e:
            results.append({"date": t.get("date"), "subject": t.get("subject"), "ok": False, "error": str(e)})
            error_count += 1

    return {
        "dry_run": req.dry_run,
        "total": len(selected),
        "success_count": success_count,
        "error_count": error_count,
        "results": results,
    }

# Mount frontend static files
STATIC_DIR = os.path.join(os.path.dirname(__file__), "static")
if os.path.exists(STATIC_DIR):
    app.mount("/static", StaticFiles(directory=STATIC_DIR), name="static")

@app.get("/", response_class=HTMLResponse)
def index_page():
    index_file = os.path.join(STATIC_DIR, "index.html")
    if os.path.exists(index_file):
        with open(index_file, "r", encoding="utf-8") as f:
            return f.read()
    return "<h1>WorkTrack AI backend running</h1>"
