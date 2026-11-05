import json
import re
from typing import Dict, Any, List, Optional
import urllib.request
from worktrack.config import GEMINI_API_KEY, LLM_PROVIDER

class AIClient:
    def __init__(self, api_key: str = GEMINI_API_KEY, provider: str = LLM_PROVIDER):
        self.api_key = api_key
        self.provider = provider

    def summarize_day(self, tasks: List[Dict[str, Any]], date_str: str) -> Dict[str, Any]:
        """
        Generates an executive summary and highlights of the day.
        Uses Gemini API if API key is configured, else uses smart rule-based synthesis.
        """
        if self.api_key and self.provider == "gemini":
            try:
                return self._call_gemini_summary(tasks, date_str)
            except Exception:
                pass # fallback to local

        return self._local_summary(tasks, date_str)

    def _local_summary(self, tasks: List[Dict[str, Any]], date_str: str) -> Dict[str, Any]:
        if not tasks:
            return {
                "summary": f"No development activity recorded for {date_str}.",
                "highlights": "No active tasks recorded."
            }

        projects = set(t.get("project_name", "General") for t in tasks)
        completed = [t for t in tasks if t.get("status") == "Completed"]
        in_progress = [t for t in tasks if t.get("status") == "In Progress"]
        investigated = [t for t in tasks if t.get("status") == "Investigated"]

        summary = (
            f"Focused on {', '.join(projects)}. Completed {len(completed)} task(s), "
            f"with {len(in_progress)} active in progress and {len(investigated)} investigated."
        )

        highlights_list = []
        for t in completed[:4]:
            highlights_list.append(f"• [{t.get('project_name')}] {t.get('title')}")
        for t in in_progress[:2]:
            highlights_list.append(f"• [In Progress] [{t.get('project_name')}] {t.get('title')}")

        return {
            "summary": summary,
            "highlights": "\n".join(highlights_list)
        }

    def _call_gemini_summary(self, tasks: List[Dict[str, Any]], date_str: str) -> Dict[str, Any]:
        url = f"https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key={self.api_key}"
        prompt = f"""
You are an executive daily work report assistant.
Analyze these software engineering tasks performed on {date_str}:
{json.dumps(tasks, indent=2)}

Generate:
1. A concise, professional 2-3 sentence executive summary of the day's achievements.
2. 3-5 bulleted highlights.

Respond ONLY in JSON format:
{{
  "summary": "...",
  "highlights": "• ...\\n• ..."
}}
"""
        payload = {
            "contents": [{"parts": [{"text": prompt}]}],
            "generationConfig": {"response_mime_type": "application/json"}
        }
        req = urllib.request.Request(
            url,
            data=json.dumps(payload).encode("utf-8"),
            headers={"Content-Type": "application/json"}
        )
        with urllib.request.urlopen(req, timeout=15) as resp:
            data = json.loads(resp.read().decode("utf-8"))
            text = data["candidates"][0]["content"]["parts"][0]["text"]
            return json.loads(text)
