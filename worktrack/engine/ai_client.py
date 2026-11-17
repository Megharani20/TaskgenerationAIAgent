import json
import re
from typing import Dict, Any, List, Optional
import urllib.request
from worktrack.config import GEMINI_API_KEY, LLM_PROVIDER

class AIClient:
    def __init__(self, api_key: str = GEMINI_API_KEY, provider: str = LLM_PROVIDER):
        self.api_key = api_key
        self.provider = provider

    def summarize_day(self, tasks: List[Dict[str, Any]], date_str: str, ai_consent: bool = False) -> Dict[str, Any]:
        """
        Generates an executive summary and highlights of the day.
        Privacy-First: Only calls external Gemini API if explicit ai_consent has been granted by the user.
        Otherwise, 100% local rule-based synthesis is used without any network calls.
        """
        if ai_consent and self.api_key and self.provider == "gemini":
            try:
                return self._call_gemini_summary(tasks, date_str)
            except Exception:
                pass # fallback to local

        return self._local_summary(tasks, date_str)

    def _local_summary(self, tasks: List[Dict[str, Any]], date_str: str) -> Dict[str, Any]:
        """
        100% offline, local rule-based summary synthesizer.
        Zero data transmitted anywhere.
        """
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
        """
        Calls Gemini API only after user explicitly grants consent.
        """
        url = f"https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key={self.api_key}"
        # Only send minimal metadata (title, category, project, status)
        minimal_tasks = [
            {"project": t.get("project_name"), "title": t.get("title"), "status": t.get("status")}
            for t in tasks
        ]
        prompt = f"""
You are an executive daily work report assistant.
Analyze these software engineering tasks performed on {date_str}:
{json.dumps(minimal_tasks, indent=2)}

Generate:
1. A concise 2-sentence executive summary of the day's engineering accomplishments.
2. 3-4 bullet point highlights.

Format your output strictly as valid JSON:
{{
  "summary": "...",
  "highlights": "• ...\\n• ..."
}}
"""
        req_body = json.dumps({
            "contents": [{
                "parts": [{"text": prompt}]
            }]
        }).encode("utf-8")

        req = urllib.request.Request(
            url,
            data=req_body,
            headers={"Content-Type": "application/json"},
            method="POST"
        )
        with urllib.request.urlopen(req, timeout=12) as response:
            res_data = json.loads(response.read().decode("utf-8"))
            candidate_text = res_data["candidates"][0]["content"]["parts"][0]["text"]
            clean_json = re.sub(r"^```json\s*", "", candidate_text.strip())
            clean_json = re.sub(r"\s*```$", "", clean_json)
            parsed = json.loads(clean_json)
            return {
                "summary": parsed.get("summary", ""),
                "highlights": parsed.get("highlights", "")
            }
