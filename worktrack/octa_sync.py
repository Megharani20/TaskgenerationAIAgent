import base64
import csv
import io
import json
import re
from datetime import datetime, timedelta
from typing import Any, Dict, List, Optional, Tuple
import openpyxl
import requests

# Keywords indicating personal/non-official projects or tooling
PERSONAL_KEYWORDS = [
    "worktrack ai",
    "task automation engine",
    "taskgenerationaiagent",
    "cloudflare tunnel",
    "antigravity chat history",
    "personal github repository",
    "mobile expense tracker",
    "expense tracker",
    "portfolio",
]

# Keywords indicating non-HMS / excluded projects (per user instruction: exclude SmartBiz)
EXCLUDED_NON_HMS_KEYWORDS = [
    "smartbiz",
]

# Keywords strongly indicating official HMS / PeopleHIMS / PTR / JOC work
OFFICIAL_KEYWORDS = [
    "hims",
    "hms",
    "peoplehims",
    "joc",
    "carenest",
    "octahims",
    "octa hims",
    "ptr-module",
    "ptr module",
    "clinical voice assistant",
    "clinical_voice_agent",
    "voxtral",
    "ollama",
    "audiorecorder",
    "erpnext",
    "frappe",
    "doctyp",
    "custom docperm",
    "patient",
    "appointment",
    "radiology",
    "lab",
    "pharmacy",
    "pharma",
    "ip admission",
    "ip visit",
    "ip nursing",
    "ip discharge",
    "bed management",
    "hospital wallet",
    "bengaluru tech summit",
    "bts",
    "yusuf",
    "ranjit",
    "ambulance",
    "insurance",
    "nursing",
    "healthcare",
    "sales invoice",
    "sales order",
    "payment entry",
]

LARGE_COMPLEX_KEYWORDS = [
    "matrix",
    "migration",
    "migrate",
    "bench updates",
    "joc-bench",
    "joc bench",
    "ported bug fixes",
    "rebuilt frontend",
    "microservices",
    "experiments/voxtral",
    "clinical voice assistant",
    "clinical_voice_agent",
    "ollama",
    "custom docperm",
    "schema json",
    "all healthcare modules",
    "bengaluru tech summit",
    "strategic roadmap",
    "redesigned login",
    "all roles directory",
    "mandatory peoplehims",
]

MEDIUM_EFFORT_KEYWORDS = [
    "created",
    "implemented",
    "integrated",
    "configured",
    "refactored",
    "dashboard",
    "print format",
    "hospital wallet",
    "permission",
    "permissions",
    "workflow",
    "patient portal",
    "screen record",
    "doctor dashboard",
    "lab upload",
    "direct lab upload",
    "auto-mapping",
    "unbillable",
]


def _split_sentences(text: str) -> List[str]:
    """Splits a task log description into individual sentences/clauses cleanly."""
    normalized = " ".join(text.replace("\r", "\n").split())
    parts = re.split(r"(?<=[.!?])\s+(?=[A-Z0-9])", normalized)
    return [p.strip() for p in parts if p.strip()]


def _contains_any(text_lower: str, keywords: List[str]) -> List[str]:
    return [kw for kw in keywords if kw in text_lower]


def _make_subject(text: str, project: str = "HMS") -> str:
    """Generates a concise Octa Task Subject (<= 75 chars) from the cleaned description."""
    clean = text.strip().rstrip(".")
    if not clean:
        return f"{project} Daily Update"

    first = re.split(r"(?<=[.!?])\s+|\n", clean)[0].strip().rstrip(".")
    if len(first) <= 75:
        return first

    truncated = first[:72].rsplit(" ", 1)[0].strip()
    return f"{truncated}..."


def _add_working_days(date_str: str, extra_days: int) -> str:
    """Adds extra_days while skipping Sundays (Mon–Sat workweek)."""
    dt = datetime.strptime(date_str, "%Y-%m-%d")
    remaining = max(0, int(extra_days))
    while remaining > 0:
        dt += timedelta(days=1)
        if dt.weekday() != 6:  # Skip Sunday
            remaining -= 1
    return dt.strftime("%Y-%m-%d")


def estimate_task_effort(text: str, start_date: str) -> Tuple[str, int, str]:
    """
    Estimates task size ('Large', 'Medium', 'Small'), extra expected working days,
    and expected end date based on task scope and complexity.
    """
    low = text.lower()
    clause_count = len([c for c in re.split(r"[.;,\n]", text) if len(c.strip()) > 12])
    char_len = len(text.strip())

    large_hits = _contains_any(low, LARGE_COMPLEX_KEYWORDS)
    medium_hits = _contains_any(low, MEDIUM_EFFORT_KEYWORDS)

    if len(large_hits) >= 2 or (large_hits and char_len >= 150) or clause_count >= 5:
        extra_days = 2 if (char_len < 210 and len(large_hits) < 2) else 3
        size_label = f"Large (+{extra_days}d)"
    elif large_hits or len(medium_hits) >= 2 or char_len >= 130 or clause_count >= 3:
        extra_days = 1 if (char_len < 180 and not large_hits) else 2
        size_label = f"Medium (+{extra_days}d)" if extra_days == 1 else f"Large (+{extra_days}d)"
    elif medium_hits or char_len >= 85:
        extra_days = 1
        size_label = "Medium (+1d)"
    else:
        extra_days = 0
        size_label = "Small (Same Day)"

    exp_end = _add_working_days(start_date, extra_days)
    return size_label, extra_days, exp_end


def classify_task_row(
    date_str: str,
    raw_text: str,
    default_project: str = "HMS",
    default_user: str = "med@weassist.co.in",
) -> Dict[str, Any]:
    """
    Classifies a single row into Official (HMS), Mixed (Cleaned), or Excluded (Personal / SmartBiz).
    Per user requirements:
    - All included official tasks use HMS project.
    - SmartBiz and Personal tools (WorkTrack AI, Expense Tracker) are excluded.
    - Expected Time is omitted (dates only).
    - Expected End Date is estimated from task size/effort; Completed On (Actual End Date) is tracked separately.
    """
    sentences = _split_sentences(raw_text)
    official_parts: List[str] = []
    excluded_parts: List[str] = []
    excluded_reasons: List[str] = []

    prev_bucket = "official"
    for sent in sentences:
        low = sent.lower()
        p_hits = _contains_any(low, PERSONAL_KEYWORDS)
        s_hits = _contains_any(low, EXCLUDED_NON_HMS_KEYWORDS)
        o_hits = _contains_any(low, OFFICIAL_KEYWORDS)

        if p_hits:
            excluded_parts.append(sent)
            excluded_reasons.append("Personal tool")
            prev_bucket = "excluded"
        elif s_hits:
            excluded_parts.append(sent)
            excluded_reasons.append("SmartBiz excluded")
            prev_bucket = "excluded"
        elif not o_hits and prev_bucket == "excluded":
            excluded_parts.append(sent)
        else:
            official_parts.append(sent)
            prev_bucket = "official"

    if excluded_parts and not official_parts:
        is_smartbiz = "SmartBiz excluded" in excluded_reasons
        classification = "excluded_smartbiz" if is_smartbiz else "excluded_personal"
        include = False
        cleaned_text = raw_text.strip()
        reason = "Excluded: SmartBiz task" if is_smartbiz else "Excluded: Personal/non-official tool"
    elif excluded_parts and official_parts:
        classification = "mixed_cleaned"
        include = True
        cleaned_text = " ".join(official_parts)
        skipped_note = "; ".join(excluded_parts)
        reason = (
            f"Mixed day: kept HMS official work, removed ({skipped_note[:80]}...)"
            if len(skipped_note) > 80
            else f"Mixed day: removed ({skipped_note})"
        )
    else:
        classification = "official"
        include = True
        cleaned_text = raw_text.strip()
        reason = "Official HMS task"

    project = default_project or "HMS"
    subject = _make_subject(cleaned_text, project=project)
    size_label, effort_days, exp_end_date = estimate_task_effort(cleaned_text, date_str)

    return {
        "date": date_str,
        "include": include,
        "classification": classification,
        "reason": reason,
        "original_text": raw_text.strip(),
        "description": cleaned_text,
        "subject": subject,
        "project": project,
        "task_user": default_user,
        "completed_by": default_user,
        "exp_start_date": date_str,
        "exp_end_date": exp_end_date,
        "completed_on": date_str,
        "task_size": size_label,
        "effort_days": effort_days,
        "status": "Completed",
        "sync_status": "pending",
        "sync_message": "",
        "octa_task_id": "",
    }


def _normalize_date(val: Any) -> Optional[str]:
    if val is None:
        return None
    if isinstance(val, datetime):
        return val.strftime("%Y-%m-%d")
    s = str(val).strip()
    if not s:
        return None
    for fmt in ("%Y-%m-%d", "%d-%m-%Y", "%d/%m/%Y", "%m/%d/%Y", "%Y/%m/%d", "%d %b %Y", "%d %B %Y"):
        try:
            return datetime.strptime(s[:10] if fmt == "%Y-%m-%d" and len(s) >= 10 else s, fmt).strftime("%Y-%m-%d")
        except ValueError:
            continue
    return None


def parse_tasks_from_csv_text(
    csv_text: str,
    start_date: str = "2026-10-04",
    default_project: str = "HMS",
    default_user: str = "med@weassist.co.in",
) -> Dict[str, Any]:
    """Parses CSV text with Date and Task columns, filtering from start_date onward."""
    reader = csv.reader(io.StringIO(csv_text.strip()))
    rows = list(reader)
    return _process_raw_rows(rows, start_date, default_project, default_user)


def parse_tasks_from_xlsx_b64(
    file_b64: str,
    start_date: str = "2026-10-04",
    default_project: str = "HMS",
    default_user: str = "med@weassist.co.in",
) -> Dict[str, Any]:
    """Parses a base64-encoded .xlsx workbook using openpyxl."""
    if "," in file_b64 and file_b64.startswith("data:"):
        file_b64 = file_b64.split(",", 1)[1]
    raw_bytes = base64.b64decode(file_b64)
    wb = openpyxl.load_workbook(io.BytesIO(raw_bytes), data_only=True)
    ws = wb.active
    rows = [[cell for cell in row] for row in ws.iter_rows(values_only=True)]
    return _process_raw_rows(rows, start_date, default_project, default_user)


def _process_raw_rows(
    rows: List[List[Any]],
    start_date: str,
    default_project: str,
    default_user: str,
) -> Dict[str, Any]:
    items: List[Dict[str, Any]] = []
    skipped_before_start: List[Dict[str, Any]] = []

    if not rows:
        return {"items": [], "skipped_before_start": [], "stats": {}}

    date_idx, task_idx = 0, 1
    start_row_idx = 0

    for i, r in enumerate(rows[:5]):
        row_low = [str(c or "").strip().lower() for c in r]
        if any(c == "date" or c.startswith("date ") or c.endswith(" date") for c in row_low) and len(r) >= 2:
            found_date = False
            found_task = False
            for j, c in enumerate(row_low):
                if not found_date and (c == "date" or c.startswith("date ") or c.endswith(" date") or c == "task_date"):
                    date_idx = j
                    found_date = True
                elif not found_task and any(k in c for k in ("task", "update", "work", "description", "summary")):
                    task_idx = j
                    found_task = True
            start_row_idx = i + 1
            break

    for r in rows[start_row_idx:]:
        if len(r) <= max(date_idx, task_idx):
            continue
        d_norm = _normalize_date(r[date_idx])
        text = str(r[task_idx] or "").strip()
        if not d_norm or not text:
            continue

        if start_date and d_norm < start_date:
            skipped_before_start.append({"date": d_norm, "text": text})
            continue

        item = classify_task_row(
            date_str=d_norm,
            raw_text=text,
            default_project=default_project,
            default_user=default_user,
        )
        items.append(item)

    stats = {
        "total_in_range": len(items),
        "skipped_before_start": len(skipped_before_start),
        "official": sum(1 for x in items if x["classification"] == "official"),
        "mixed_cleaned": sum(1 for x in items if x["classification"] == "mixed_cleaned"),
        "excluded_smartbiz": sum(1 for x in items if x["classification"] == "excluded_smartbiz"),
        "excluded_personal": sum(1 for x in items if x["classification"] == "excluded_personal"),
        "selected_for_sync": sum(1 for x in items if x["include"]),
    }

    return {
        "items": items,
        "skipped_before_start": skipped_before_start,
        "stats": stats,
    }


class OctaClient:
    """
    Frappe / ERPNext REST client for Octa Task management.
    Supports both API Key/Secret tokens and email/password session login.
    - Dynamically resolves Project names (e.g. 'HMS' -> 'PROJ-0022').
    - Dynamically discovers Task User / Choose User fieldname on Task DocType.
    - Never sends expected_time unless explicitly provided (dates only).
    """

    def __init__(
        self,
        base_url: str,
        auth_mode: str = "token",
        api_key: str = "",
        api_secret: str = "",
        username: str = "",
        password: str = "",
    ):
        self.base_url = base_url.strip().rstrip("/")
        self.auth_mode = auth_mode
        self.session = requests.Session()
        self.session.headers.update({"Accept": "application/json", "Content-Type": "application/json"})
        self._task_user_field: Optional[str] = None
        self._task_fields: Dict[str, Dict[str, Any]] = {}
        self._projects_cache: List[Dict[str, str]] = []

        if auth_mode == "token" and api_key and api_secret:
            self.session.headers["Authorization"] = f"token {api_key.strip()}:{api_secret.strip()}"
        elif auth_mode == "password" and username and password:
            self._login_with_password(username.strip(), password)

    def _login_with_password(self, username: str, password: str):
        url = f"{self.base_url}/api/method/login"
        res = self.session.post(url, json={"usr": username, "pwd": password}, timeout=15)
        if res.status_code != 200:
            raise ValueError(f"Octa login failed ({res.status_code}): {res.text[:250]}")

    def _load_projects(self) -> List[Dict[str, str]]:
        if self._projects_cache:
            return self._projects_cache
        try:
            res = self.session.get(
                f"{self.base_url}/api/resource/Project",
                params={"fields": json.dumps(["name", "project_name", "status"]), "limit_page_length": 200},
                timeout=15,
            )
            if res.status_code == 200:
                self._projects_cache = res.json().get("data", [])
        except Exception:
            pass
        return self._projects_cache

    def resolve_project_id(self, project_label_or_id: str) -> str:
        """
        Resolves human project_name (e.g. 'HMS') to its Frappe Link ID (e.g. 'PROJ-0022').
        """
        target = (project_label_or_id or "").strip()
        if not target:
            return target
        projects = self._load_projects()
        for p in projects:
            if (p.get("name") or "").strip().lower() == target.lower():
                return p["name"]
        for p in projects:
            if (p.get("project_name") or "").strip().lower() == target.lower():
                return p["name"]
        return target

    def test_connection(self) -> Dict[str, Any]:
        """Verifies authentication, Task DocType schema, Projects mapping, and recent HMS tasks."""
        user_res = self.session.get(f"{self.base_url}/api/method/frappe.auth.get_logged_user", timeout=15)
        if user_res.status_code != 200:
            raise ValueError(f"Unable to verify Octa user ({user_res.status_code}): {user_res.text[:250]}")
        logged_user = user_res.json().get("message", "")

        schema_info = self.inspect_task_schema()
        projects = self._load_projects()
        hms_id = self.resolve_project_id("HMS")

        recent_tasks: List[Dict[str, Any]] = []
        try:
            t_res = self.session.get(
                f"{self.base_url}/api/resource/Task",
                params={
                    "fields": json.dumps(["name", "subject", "project", "status", "exp_start_date", "completed_on"]),
                    "order_by": "creation desc",
                    "limit_page_length": 10,
                },
                timeout=15,
            )
            if t_res.status_code == 200:
                recent_tasks = t_res.json().get("data", [])
        except Exception:
            pass

        return {
            "connected": True,
            "logged_user": logged_user,
            "task_user_field": schema_info.get("task_user_field"),
            "hms_project_id": hms_id,
            "projects": projects,
            "recent_tasks": recent_tasks,
        }

    def inspect_task_schema(self) -> Dict[str, Any]:
        """Discovers exact fieldnames on Octa's Task DocType (e.g. custom Task User / Choose User)."""
        if self._task_fields:
            return {"task_user_field": self._task_user_field, "fields": self._task_fields}

        fields_map: Dict[str, Dict[str, Any]] = {}
        try:
            res = self.session.get(
                f"{self.base_url}/api/method/frappe.desk.form.load.getdoctype",
                params={"doctype": "Task"},
                timeout=15,
            )
            if res.status_code == 200:
                docs = res.json().get("docs", [])
                for d in docs:
                    if d.get("name") == "Task":
                        for f in d.get("fields", []):
                            fname = f.get("fieldname")
                            if fname:
                                fields_map[fname] = f
        except Exception:
            pass

        if not fields_map:
            try:
                sample = self.session.get(
                    f"{self.base_url}/api/resource/Task",
                    params={"limit_page_length": 1},
                    timeout=15,
                )
                if sample.status_code == 200 and sample.json().get("data"):
                    tname = sample.json()["data"][0]["name"]
                    detail = self.session.get(f"{self.base_url}/api/resource/Task/{tname}", timeout=15)
                    if detail.status_code == 200:
                        for k in detail.json().get("data", {}).keys():
                            fields_map[k] = {"fieldname": k, "label": k}
            except Exception:
                pass

        # Locate Task User / Choose User fieldname
        user_field = None
        for fname, meta in fields_map.items():
            label = str(meta.get("label") or "").lower()
            if fname in ("task_user", "custom_task_user", "choose_user", "custom_choose_user", "assigned_to"):
                user_field = fname
                break
            if any(lbl in label for lbl in ("task user", "choose user")):
                user_field = fname
                break

        self._task_fields = fields_map
        self._task_user_field = user_field
        return {"task_user_field": user_field, "fields": fields_map}

    def _find_existing_task(self, subject: str, exp_start_date: str) -> Optional[str]:
        try:
            filters = json.dumps([["subject", "=", subject], ["exp_start_date", "=", exp_start_date]])
            res = self.session.get(
                f"{self.base_url}/api/resource/Task",
                params={"filters": filters, "limit_page_length": 1},
                timeout=15,
            )
            if res.status_code == 200:
                data = res.json().get("data", [])
                if data:
                    return data[0].get("name")
        except Exception:
            pass
        return None

    def _close_linked_todos(self, task_name: str) -> int:
        """Closes any open ToDo documents linked to this Task (mirrors 'Close the To Do' button)."""
        closed_count = 0
        try:
            filters = json.dumps([["reference_type", "=", "Task"], ["reference_name", "=", task_name], ["status", "=", "Open"]])
            res = self.session.get(
                f"{self.base_url}/api/resource/ToDo",
                params={"filters": filters, "limit_page_length": 20},
                timeout=15,
            )
            if res.status_code == 200:
                todos = res.json().get("data", [])
                for todo in todos:
                    tname = todo.get("name")
                    if tname:
                        upd = self.session.put(
                            f"{self.base_url}/api/resource/ToDo/{tname}",
                            json={"status": "Closed"},
                            timeout=15,
                        )
                        if upd.status_code == 200:
                            closed_count += 1
        except Exception:
            pass
        return closed_count

    def sync_task(self, task: Dict[str, Any], dry_run: bool = False) -> Dict[str, Any]:
        """
        Follows Octa's exact Task completion flow (dates only, no expected_time):
        1. Resolve Project ('HMS' -> 'PROJ-XXXX') and create/update Task with timeline & description.
        2. Close any open linked ToDo records ('Close the To Do').
        3. Update status='Completed', completed_by, completed_on, and save.
        """
        schema = self.inspect_task_schema()
        task_user_field = schema.get("task_user_field")
        project_id = self.resolve_project_id(task.get("project") or "HMS")

        initial_payload: Dict[str, Any] = {
            "subject": task["subject"],
            "project": project_id,
            "exp_start_date": task.get("exp_start_date"),
            "exp_end_date": task.get("exp_end_date") or task.get("exp_start_date"),
            "description": task.get("description") or "",
        }
        if task_user_field and task.get("task_user"):
            initial_payload[task_user_field] = task["task_user"]

        actual_end_val = task.get("completed_on") or task.get("exp_start_date")
        completion_payload: Dict[str, Any] = {
            "status": "Completed",
            "completed_by": task.get("completed_by") or task.get("task_user") or "med@weassist.co.in",
            "completed_on": actual_end_val,
        }
        task_fields = schema.get("fields") or {}
        if "act_end_date" in task_fields:
            completion_payload["act_end_date"] = actual_end_val
        elif "actual_end_date" in task_fields:
            completion_payload["actual_end_date"] = actual_end_val

        if dry_run:
            return {
                "dry_run": True,
                "subject": task["subject"],
                "resolved_project_id": project_id,
                "initial_payload": initial_payload,
                "completion_payload": completion_payload,
                "task_user_field_detected": task_user_field,
            }

        existing_name = self._find_existing_task(task["subject"], task.get("exp_start_date", ""))
        if existing_name:
            res = self.session.put(
                f"{self.base_url}/api/resource/Task/{existing_name}",
                json=initial_payload,
                timeout=15,
            )
            action = "updated"
        else:
            res = self.session.post(
                f"{self.base_url}/api/resource/Task",
                json=initial_payload,
                timeout=15,
            )
            action = "created"

        if res.status_code not in (200, 201):
            raise ValueError(f"Failed to save Task ({res.status_code}): {res.text[:300]}")

        task_doc = res.json().get("data", {})
        task_name = task_doc.get("name") or existing_name

        # Step 2: Close any linked ToDos ("Close the To Do")
        todos_closed = self._close_linked_todos(task_name)

        # Step 3: Update Status -> Completed, Completed By, Completed On & Save
        comp_res = self.session.put(
            f"{self.base_url}/api/resource/Task/{task_name}",
            json=completion_payload,
            timeout=15,
        )
        if comp_res.status_code not in (200, 201):
            raise ValueError(f"Task {task_name} saved, but marking Completed failed ({comp_res.status_code}): {comp_res.text[:300]}")

        return {
            "dry_run": False,
            "action": action,
            "task_id": task_name,
            "todos_closed": todos_closed,
            "status": "Completed",
        }
