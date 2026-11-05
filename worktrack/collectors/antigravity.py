import os
import json
import sqlite3
import re
from datetime import datetime, date
from dateutil import parser
from typing import List, Dict, Any, Optional
from worktrack.config import ANTIGRAVITY_DB_PATH, ANTIGRAVITY_BRAIN_DIR

class AntigravityCollector:
    def __init__(self, db_path=ANTIGRAVITY_DB_PATH, brain_dir=ANTIGRAVITY_BRAIN_DIR):
        self.db_path = str(db_path)
        self.brain_dir = brain_dir

    def _get_read_only_conn(self) -> Optional[sqlite3.Connection]:
        if not os.path.exists(self.db_path):
            return None
        # Connect in read-only URI mode to ensure we never corrupt Antigravity
        uri = f"file:{self.db_path}?mode=ro"
        try:
            conn = sqlite3.connect(uri, uri=True)
            conn.row_factory = sqlite3.Row
            return conn
        except Exception as e:
            # Fallback to normal read
            try:
                conn = sqlite3.connect(self.db_path)
                conn.row_factory = sqlite3.Row
                return conn
            except:
                return None

    def get_conversations_for_date(self, target_date: str) -> List[Dict[str, Any]]:
        """
        Extracts conversations that had activity on the target_date (YYYY-MM-DD).
        """
        conn = self._get_read_only_conn()
        if not conn:
            return []

        cursor = conn.cursor()
        # Query all recent conversations
        cursor.execute("""
            SELECT conversation_id, title, preview, step_count, last_modified_time, workspace_uris, status
            FROM conversation_summaries
            ORDER BY last_modified_time DESC
        """)
        rows = cursor.fetchall()
        conn.close()

        results = []
        for row in rows:
            conv_id = row["conversation_id"]
            last_mod = row["last_modified_time"]
            workspace_uris = row["workspace_uris"] or "[]"

            # Parse workspace to detect project name
            project_name = "General Antigravity"
            try:
                uris = json.loads(workspace_uris)
                if uris and len(uris) > 0:
                    path = uris[0].replace("file://", "")
                    project_name = os.path.basename(path.rstrip("/"))
            except:
                pass

            # Check if transcript exists and has activity on target_date
            transcript_file = self.brain_dir / conv_id / ".system_generated" / "logs" / "transcript.jsonl"
            transcript_activity = self._parse_transcript_for_date(transcript_file, target_date)

            is_date_match = False
            # Also check last_modified_time
            if last_mod:
                try:
                    dt = parser.parse(last_mod)
                    # convert to local date
                    local_dt = dt.astimezone()
                    if local_dt.strftime("%Y-%m-%d") == target_date:
                        is_date_match = True
                except:
                    pass

            if transcript_activity["matched"] or is_date_match:
                results.append({
                    "conversation_id": conv_id,
                    "title": row["title"] or "Untitled Conversation",
                    "preview": row["preview"] or "",
                    "project_name": project_name,
                    "step_count": row["step_count"],
                    "last_modified": last_mod,
                    "user_requests": transcript_activity["user_requests"],
                    "actions_performed": transcript_activity["actions"],
                    "files_touched": transcript_activity["files"]
                })

        return results

    def _parse_transcript_for_date(self, transcript_path, target_date: str) -> Dict[str, Any]:
        result = {
            "matched": False,
            "user_requests": [],
            "actions": [],
            "files": []
        }
        if not os.path.exists(transcript_path):
            return result

        try:
            with open(transcript_path, "r", encoding="utf-8", errors="ignore") as f:
                for line in f:
                    if not line.strip():
                        continue
                    try:
                        step = json.loads(line)
                    except:
                        continue

                    created_at = step.get("created_at")
                    if created_at:
                        try:
                            dt = parser.parse(created_at).astimezone()
                            if dt.strftime("%Y-%m-%d") == target_date:
                                result["matched"] = True
                            else:
                                continue
                        except:
                            pass

                    # Extract user request content
                    if step.get("type") == "USER_INPUT":
                        content = step.get("content", "")
                        # Remove system metadata tags
                        clean = re.sub(r"<ADDITIONAL_METADATA>.*?</ADDITIONAL_METADATA>", "", content, flags=re.DOTALL)
                        clean = re.sub(r"<USER_SETTINGS_CHANGE>.*?</USER_SETTINGS_CHANGE>", "", clean, flags=re.DOTALL)
                        clean = re.sub(r"<SYSTEM_MESSAGE>.*?</SYSTEM_MESSAGE>", "", clean, flags=re.DOTALL)
                        clean = re.sub(r"</?USER_REQUEST>", "", clean).strip()
                        # Clean system messages
                        if clean and not clean.startswith("<") and len(clean) > 5:
                            # take first 250 chars if too long
                            summary_req = clean[:250].strip().replace("\n", " ")
                            if summary_req not in result["user_requests"]:
                                result["user_requests"].append(summary_req)

                    # Extract tools called or actions
                    tool_calls = step.get("tool_calls", [])
                    for tc in tool_calls:
                        tool_action = tc.get("toolAction")
                        if tool_action and tool_action not in result["actions"]:
                            result["actions"].append(tool_action)
                        # files modified
                        args = tc.get("arguments", {})
                        if isinstance(args, dict):
                            tf = args.get("TargetFile") or args.get("AbsolutePath")
                            if tf and tf not in result["files"]:
                                result["files"].append(os.path.basename(tf))
        except Exception:
            pass

        return result
