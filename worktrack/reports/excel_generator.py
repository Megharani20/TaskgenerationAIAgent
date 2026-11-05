import os
from datetime import datetime
from typing import List, Dict, Any
import openpyxl
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.utils import get_column_letter

class ExcelReportGenerator:
    def __init__(self):
        pass

    def generate(self, report_data: Dict[str, Any], output_path: str) -> str:
        """
        Creates an executive, beautifully styled Excel spreadsheet.
        report_data contains:
          - title: e.g. "Daily Work Report" or "Weekly Work Report"
          - period: e.g. "04 November 2026" or "28 Oct 2026 - 02 Nov 2026"
          - summary: executive summary string
          - tasks: list of task dicts
          - stats: task stats dict
        """
        wb = openpyxl.Workbook()
        ws = wb.active
        ws.title = "Work Report"

        # Theme Colors
        NAVY_FILL = PatternFill(start_color="1E293B", end_color="1E293B", fill_type="solid")
        HEADER_FILL = PatternFill(start_color="334155", end_color="334155", fill_type="solid")
        LIGHT_BG = PatternFill(start_color="F8FAFC", end_color="F8FAFC", fill_type="solid")

        STATUS_FILLS = {
            "Completed": PatternFill(start_color="DCFCE7", end_color="DCFCE7", fill_type="solid"),   # Emerald light
            "In Progress": PatternFill(start_color="DBEAFE", end_color="DBEAFE", fill_type="solid"), # Blue light
            "Investigated": PatternFill(start_color="FEF3C7", end_color="FEF3C7", fill_type="solid"),# Amber light
            "Pending": PatternFill(start_color="F1F5F9", end_color="F1F5F9", fill_type="solid"),     # Slate light
        }
        STATUS_FONTS = {
            "Completed": Font(name="Calibri", size=10, bold=True, color="166534"),
            "In Progress": Font(name="Calibri", size=10, bold=True, color="1E40AF"),
            "Investigated": Font(name="Calibri", size=10, bold=True, color="92400E"),
            "Pending": Font(name="Calibri", size=10, bold=True, color="475569"),
        }

        thin_border = Border(
            left=Side(style='thin', color='E2E8F0'),
            right=Side(style='thin', color='E2E8F0'),
            top=Side(style='thin', color='E2E8F0'),
            bottom=Side(style='thin', color='E2E8F0')
        )

        # Title Block
        ws.merge_cells("A1:G1")
        title_cell = ws["A1"]
        title_cell.value = f"WorkTrack AI — {report_data.get('title', 'Daily Work Report')}"
        title_cell.font = Font(name="Calibri", size=16, bold=True, color="FFFFFF")
        title_cell.fill = NAVY_FILL
        title_cell.alignment = Alignment(horizontal="left", vertical="center", indent=1)
        ws.row_dimensions[1].height = 40

        # Subtitle / Period
        ws.merge_cells("A2:G2")
        sub_cell = ws["A2"]
        sub_cell.value = f"Date / Period: {report_data.get('period', '')}  |  Generated on: {datetime.now().strftime('%Y-%m-%d %H:%M')}"
        sub_cell.font = Font(name="Calibri", size=10, italic=True, color="64748B")
        sub_cell.alignment = Alignment(horizontal="left", vertical="center", indent=1)
        ws.row_dimensions[2].height = 20

        # Executive Summary Box
        ws.merge_cells("A4:G4")
        summary_title = ws["A4"]
        summary_title.value = "Executive Summary"
        summary_title.font = Font(name="Calibri", size=11, bold=True, color="1E293B")
        ws.row_dimensions[4].height = 20

        ws.merge_cells("A5:G5")
        summary_box = ws["A5"]
        summary_box.value = report_data.get("summary", "No summary provided.")
        summary_box.font = Font(name="Calibri", size=10, color="334155")
        summary_box.alignment = Alignment(wrap_text=True, vertical="top")
        summary_box.fill = LIGHT_BG
        ws.row_dimensions[5].height = 45

        # Table Headers
        headers = ["#", "Project", "Task Title", "Description", "Category", "Status", "Source / Evidence"]
        start_row = 7
        ws.row_dimensions[start_row].height = 25

        for col_idx, header in enumerate(headers, 1):
            cell = ws.cell(row=start_row, column=col_idx)
            cell.value = header
            cell.font = Font(name="Calibri", size=10, bold=True, color="FFFFFF")
            cell.fill = HEADER_FILL
            cell.alignment = Alignment(horizontal="center" if col_idx in [1, 5, 6] else "left", vertical="center")

        # Table Rows
        tasks = report_data.get("tasks", [])
        current_row = start_row + 1

        for idx, task in enumerate(tasks, 1):
            ws.row_dimensions[current_row].height = 24

            # Col 1: Index
            c1 = ws.cell(row=current_row, column=1, value=idx)
            c1.alignment = Alignment(horizontal="center", vertical="center")

            # Col 2: Project
            c2 = ws.cell(row=current_row, column=2, value=task.get("project_name", "General"))
            c2.font = Font(name="Calibri", size=10, bold=True)
            c2.alignment = Alignment(vertical="center")

            # Col 3: Task Title
            c3 = ws.cell(row=current_row, column=3, value=task.get("title", ""))
            c3.alignment = Alignment(vertical="center")

            # Col 4: Description
            c4 = ws.cell(row=current_row, column=4, value=task.get("description", ""))
            c4.alignment = Alignment(vertical="center", wrap_text=True)

            # Col 5: Category
            c5 = ws.cell(row=current_row, column=5, value=task.get("category", "Development"))
            c5.alignment = Alignment(horizontal="center", vertical="center")

            # Col 6: Status
            status_val = task.get("status", "Completed")
            c6 = ws.cell(row=current_row, column=6, value=status_val)
            c6.alignment = Alignment(horizontal="center", vertical="center")
            if status_val in STATUS_FILLS:
                c6.fill = STATUS_FILLS[status_val]
                c6.font = STATUS_FONTS[status_val]

            # Col 7: Source
            sources = task.get("sources", {})
            src_str = ""
            if isinstance(sources, dict):
                if sources.get("commit_hash"):
                    src_str = f"Git: {sources['commit_hash']}"
                elif sources.get("conversation_id"):
                    src_str = "Antigravity Chat"
                elif sources.get("type") == "git_working_tree":
                    src_str = "Local Code Changes"
                elif sources.get("type") == "manual":
                    src_str = "Manual Entry"
            c7 = ws.cell(row=current_row, column=7, value=src_str)
            c7.font = Font(name="Calibri", size=9, color="64748B")
            c7.alignment = Alignment(vertical="center")

            # Apply borders
            for c_idx in range(1, 8):
                ws.cell(row=current_row, column=c_idx).border = thin_border

            current_row += 1

        # Adjust Column Widths
        col_widths = {1: 6, 2: 24, 3: 35, 4: 45, 5: 16, 6: 16, 7: 22}
        for col_idx, width in col_widths.items():
            col_letter = get_column_letter(col_idx)
            ws.column_dimensions[col_letter].width = width

        os.makedirs(os.path.dirname(output_path), exist_ok=True)
        wb.save(output_path)
        return output_path
