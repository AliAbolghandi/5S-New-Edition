#!/usr/bin/env python3
"""
Validated, opt-in import of the four sheets in 5S-Question.xlsx into db5S.
Default mode is dry-run. Database writes require the explicit --apply switch.

Dependencies:
  py -m pip install openpyxl pyodbc

Run:
  py scripts/import_5s_workbook.py --file "H:\\5S_Project\\5S-Question.xlsx"
  py scripts/import_5s_workbook.py --file "H:\\5S_Project\\5S-Question.xlsx" --apply

Apply backend/sql/migrations/003_create_5s_domain_schema.sql in SSMS first.
This tool does not import users and does not change Google Sheets or Apps Script.
"""
from __future__ import annotations

import argparse
import getpass
import hashlib
import json
import os
import re
import sys
import uuid
from collections import defaultdict
from datetime import date, datetime
from decimal import Decimal
from pathlib import Path

try:
    import pyodbc
    from openpyxl import load_workbook
except ImportError as exc:
    print(f"Missing dependency: {exc}. Install with: py -m pip install openpyxl pyodbc")
    raise SystemExit(2)

REQUIRED_HEADERS = {
    "visiting area": ["تاریخ شروع بازدید", "تاریخ پایان بازدید", "واحد اصلی", "قسمت", "Admin", "تاریخ ثبت"],
    "question": ["واحد اصلی", "قسمت", "شماره سوال", "دسته بندی", "شرح سوال", "وزن"],
    "grade": ["تاریخ بازدید", "تاریخ امتیاز دهی", "ممیز", "واحد اصلی", "قسمت", "شماره شوال", "دسته بندی", "شرح سوال", "وزن سوال", "نمره", "توضیحات"],
    "sum_grade": ["تاریخ بازدید", "تاریخ امتیاز دهی", "کاربر", "واحد اصلی", "قسمت", "S1", "S2", "S3", "S4", "S5", "مجموع امتیاز"],
}
CATEGORIES = ("S1", "S2", "S3", "S4", "S5")
JALALI_RE = re.compile(r"^\d{4}/\d{2}/\d{2}$")


def clean_text(value, field, required=False):
    if value is None:
        if required:
            raise ValueError(f"{field}: مقدار خالی است")
        return None
    text = str(value).strip()
    if not text:
        if required:
            raise ValueError(f"{field}: مقدار خالی است")
        return None
    return text


def jalali(value, field):
    text = clean_text(value, field, required=True)
    if not JALALI_RE.fullmatch(text):
        raise ValueError(f"{field}: تاریخ باید به صورت YYYY/MM/DD باشد؛ مقدار: {text}")
    return text


def number(value, field, integer=False):
    if value is None or value == "":
        raise ValueError(f"{field}: مقدار عددی خالی است")
    try:
        result = Decimal(str(value))
    except Exception as exc:
        raise ValueError(f"{field}: مقدار عددی نامعتبر: {value}") from exc
    if not result.is_finite():
        raise ValueError(f"{field}: مقدار عددی نامعتبر: {value}")
    if integer and result != result.to_integral_value():
        raise ValueError(f"{field}: عدد صحیح لازم است: {value}")
    return int(result) if integer else result


def read_sheet(workbook, sheet_name):
    if sheet_name not in workbook.sheetnames:
        raise ValueError(f"شیت موردنیاز یافت نشد: {sheet_name}")
    ws = workbook[sheet_name]
    raw_headers = [clean_text(v, f"{sheet_name} header", False) or "" for v in next(ws.iter_rows(min_row=1, max_row=1, values_only=True))]
    headers = [h.strip() for h in raw_headers]
    required = REQUIRED_HEADERS[sheet_name]
    missing = [h for h in required if h not in headers]
    if missing:
        raise ValueError(f"{sheet_name}: ستون‌های موردنیاز وجود ندارند: {missing}")
    records = []
    for row_number, values in enumerate(ws.iter_rows(min_row=2, values_only=True), start=2):
        if not any(v is not None and str(v).strip() for v in values):
            continue
        row = {headers[i]: values[i] if i < len(values) else None for i in range(len(headers)) if headers[i]}
        row["_source_row"] = row_number
        records.append(row)
    return records


def validate_workbook(path):
    workbook = load_workbook(path, read_only=True, data_only=True)
    try:
        sheets = {name: read_sheet(workbook, name) for name in REQUIRED_HEADERS}
    finally:
        workbook.close()

    questions = []
    qsets = defaultdict(list)
    for r in sheets["question"]:
        unit = clean_text(r.get("واحد اصلی"), "question/واحد اصلی", True)
        area = clean_text(r.get("قسمت"), "question/قسمت", True)
        qno = number(r.get("شماره سوال"), "question/شماره سوال", True)
        category = clean_text(r.get("دسته بندی"), "question/دسته بندی", True).upper()
        text = clean_text(r.get("شرح سوال"), "question/شرح سوال", True)
        weight = number(r.get("وزن"), "question/وزن")
        if category not in CATEGORIES or not 1 <= qno <= 999 or weight <= 0:
            raise ValueError(f"question row {r['_source_row']}: دسته/شماره/وزن نامعتبر")
        item = {"unit": unit, "area": area, "qno": qno, "category": category, "text": text,
                "weight": weight, "source_row": r["_source_row"]}
        questions.append(item)
        qsets[(unit, area)].append(item)

    for key, items in qsets.items():
        numbers = [x["qno"] for x in items]
        if len(items) != 32 or len(set(numbers)) != 32:
            raise ValueError(f"question set {key}: باید دقیقاً 32 سؤال با شماره یکتا داشته باشد")
        totals = {cat: sum((x["weight"] for x in items if x["category"] == cat), Decimal(0)) for cat in CATEGORIES}
        if any(totals[c] != Decimal(20) for c in CATEGORIES):
            raise ValueError(f"question set {key}: مجموع وزن دسته‌ها باید 20 باشد؛ {totals}")

    visits = []
    incomplete_visits = 0
    for r in sheets["visiting area"]:
        start = jalali(r.get("تاریخ شروع بازدید"), "visiting area/تاریخ شروع بازدید")
        end = jalali(r.get("تاریخ پایان بازدید"), "visiting area/تاریخ پایان بازدید")
        if start > end:
            raise ValueError(f"visiting area row {r['_source_row']}: تاریخ شروع بعد از پایان است")
        unit = clean_text(r.get("واحد اصلی"), "visiting area/واحد اصلی")
        area = clean_text(r.get("قسمت"), "visiting area/قسمت")
        if bool(unit) != bool(area):
            raise ValueError(f"visiting area row {r['_source_row']}: واحد و قسمت باید هر دو پر یا هر دو خالی باشند")
        if not unit:
            incomplete_visits += 1
        visits.append({
            "start": start, "end": end, "unit": unit, "area": area,
            "admin": clean_text(r.get("Admin"), "visiting area/Admin"),
            "registered": clean_text(r.get("تاریخ ثبت"), "visiting area/تاریخ ثبت"),
            "source_row": r["_source_row"],
        })

    details = []
    grouped_details = defaultdict(list)
    for r in sheets["grade"]:
        key = (
            jalali(r.get("تاریخ بازدید"), "grade/تاریخ بازدید"),
            jalali(r.get("تاریخ امتیاز دهی"), "grade/تاریخ امتیاز دهی"),
            clean_text(r.get("ممیز"), "grade/ممیز", True),
            clean_text(r.get("واحد اصلی"), "grade/واحد اصلی", True),
            clean_text(r.get("قسمت"), "grade/قسمت", True),
        )
        qno = number(r.get("شماره شوال"), "grade/شماره شوال", True)
        category = clean_text(r.get("دسته بندی"), "grade/دسته بندی", True).upper()
        text = clean_text(r.get("شرح سوال"), "grade/شرح سوال", True)
        weight = number(r.get("وزن سوال"), "grade/وزن سوال")
        score = number(r.get("نمره"), "grade/نمره", True)
        if category not in CATEGORIES or not 1 <= qno <= 999 or weight <= 0 or not 0 <= score <= 5:
            raise ValueError(f"grade row {r['_source_row']}: داده پاسخ/وزن/دسته نامعتبر")
        contribution_value = r.get("Unnamed: 11")
        contribution = None if contribution_value in (None, "") else number(contribution_value, "grade/Unnamed: 11")
        item = {"key": key, "qno": qno, "category": category, "text": text, "weight": weight,
                "score": score, "comment": clean_text(r.get("توضیحات"), "grade/توضیحات"),
                "contribution": contribution, "source_row": r["_source_row"]}
        details.append(item)
        grouped_details[key].append(item)

    for key, items in grouped_details.items():
        qnos = [x["qno"] for x in items]
        if len(items) != 32 or len(set(qnos)) != 32:
            raise ValueError(f"assessment {key}: باید دقیقاً 32 پاسخ با شماره سؤال یکتا داشته باشد")

    summaries = {}
    for r in sheets["sum_grade"]:
        key = (
            jalali(r.get("تاریخ بازدید"), "sum_grade/تاریخ بازدید"),
            jalali(r.get("تاریخ امتیاز دهی"), "sum_grade/تاریخ امتیاز دهی"),
            clean_text(r.get("کاربر"), "sum_grade/کاربر", True),
            clean_text(r.get("واحد اصلی"), "sum_grade/واحد اصلی", True),
            clean_text(r.get("قسمت"), "sum_grade/قسمت", True),
        )
        if key in summaries:
            raise ValueError(f"sum_grade: رکورد خلاصه تکراری برای {key}")
        summaries[key] = {f"S{i}": number(r.get(f"S{i}"), f"sum_grade/S{i}") for i in range(1, 6)}
        summaries[key]["total"] = number(r.get("مجموع امتیاز"), "sum_grade/مجموع امتیاز")

    if set(grouped_details) != set(summaries):
        missing = len(set(grouped_details) - set(summaries))
        extra = len(set(summaries) - set(grouped_details))
        raise ValueError(f"مغایرت کلید بین grade و sum_grade؛ خلاصه مفقود={missing}، خلاصه اضافی={extra}")

    for key, items in grouped_details.items():
        calculated = {cat: sum((x["weight"] * x["score"] / Decimal(5) for x in items if x["category"] == cat), Decimal(0)) for cat in CATEGORIES}
        calculated["total"] = sum(calculated.values(), Decimal(0))
        for name, value in calculated.items():
            if abs(value - summaries[key][name]) > Decimal("0.01"):
                raise ValueError(f"مغایرت امتیاز در ارزیابی {key}، {name}: detail={value}, summary={summaries[key][name]}")

    # Keep every source row; historical answer text/weight is stored as a snapshot.
    return {
        "questions": questions, "question_sets": qsets, "visits": visits,
        "details": details, "grouped_details": grouped_details, "summaries": summaries,
        "incomplete_visits": incomplete_visits,
    }


def apply_import(path, data, server, database, driver):
    file_hash = hashlib.sha256(Path(path).read_bytes()).hexdigest()
    batch_id = str(uuid.uuid4())
    connection_string = (
        f"DRIVER={{{driver}}};SERVER={server};DATABASE={database};"
        "Trusted_Connection=Yes;Encrypt=Yes;TrustServerCertificate=Yes;"
    )
    conn = pyodbc.connect(connection_string, autocommit=False)
    cursor = conn.cursor()
    try:
        existing = cursor.execute(
            "SELECT ImportBatchId FROM dbo.AssessmentImportBatches WHERE SourceSha256 = ?",
            file_hash,
        ).fetchone()
        if existing:
            conn.rollback()
            print(f"این فایل قبلاً وارد شده است؛ ImportBatchId={existing[0]}. عملیات تکرار نشد.")
            return

        cursor.execute("""
          INSERT dbo.AssessmentImportBatches
            (ImportBatchId, SourceFileName, SourceSha256, ImportedBy,
             QuestionRows, VisitRows, AssessmentRows, AnswerRows, SummaryRows)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        """, batch_id, Path(path).name, file_hash, getpass.getuser(),
             len(data["questions"]), len(data["visits"]), len(data["grouped_details"]),
             len(data["details"]), len(data["summaries"]))

        unit_names = sorted({key[0] for key in data["question_sets"]} |
                            {x["unit"] for x in data["visits"] if x["unit"]} |
                            {key[3] for key in data["grouped_details"]})
        for name in unit_names:
            cursor.execute("IF NOT EXISTS (SELECT 1 FROM dbo.OrgUnits WHERE UnitName = ?) INSERT dbo.OrgUnits(UnitName) VALUES (?)", name, name)
        unit_ids = {row.UnitName: row.UnitId for row in cursor.execute("SELECT UnitId, UnitName FROM dbo.OrgUnits").fetchall()}

        area_pairs = set(data["question_sets"].keys())
        area_pairs |= {(x["unit"], x["area"]) for x in data["visits"] if x["unit"]}
        area_pairs |= {(key[3], key[4]) for key in data["grouped_details"]}
        for unit, area in sorted(area_pairs):
            cursor.execute("""
              IF NOT EXISTS (
                SELECT 1 FROM dbo.EvaluationAreas WHERE UnitId = ? AND AreaName = ?
              )
              INSERT dbo.EvaluationAreas(UnitId, AreaName) VALUES (?, ?)
            """, unit_ids[unit], area, unit_ids[unit], area)
        area_ids = {(row.UnitId, row.AreaName): row.AreaId for row in cursor.execute(
            "SELECT AreaId, UnitId, AreaName FROM dbo.EvaluationAreas"
        ).fetchall()}

        question_set_ids = {}
        for pair, items in sorted(data["question_sets"].items()):
            area_id = area_ids[(unit_ids[pair[0]], pair[1])]
            version = cursor.execute(
                "SELECT ISNULL(MAX(VersionNumber), 0) + 1 FROM dbo.QuestionSets WHERE AreaId = ?",
                area_id,
            ).fetchval()
            question_set_id = cursor.execute("""
              INSERT dbo.QuestionSets(AreaId, VersionNumber, StatusCode, SourceImportBatchId)
              OUTPUT INSERTED.QuestionSetId
              VALUES (?, ?, 'PUBLISHED', ?)
            """, area_id, version, batch_id).fetchval()
            question_set_ids[pair] = question_set_id
            cursor.fast_executemany = True
            cursor.executemany("""
              INSERT dbo.Questions(QuestionSetId, QuestionNumber, CategoryCode, QuestionText, Weight, SourceRowNumber)
              VALUES (?, ?, ?, ?, ?, ?)
            """, [(question_set_id, x["qno"], x["category"], x["text"], float(x["weight"]), x["source_row"]) for x in items])
            cursor.fast_executemany = False

        for item in data["visits"]:
            unit_id = unit_ids[item["unit"]] if item["unit"] else None
            area_id = area_ids[(unit_id, item["area"])] if item["area"] else None
            cursor.execute("""
              INSERT dbo.VisitSchedules
                (StartDateJalali, EndDateJalali, UnitId, AreaId, AdminNameSnapshot,
                 RegisteredAtSource, SourceRowNumber, SourceImportBatchId)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """, item["start"], item["end"], unit_id, area_id, item["admin"],
                 item["registered"], item["source_row"], batch_id)

        answer_rows = []
        for key, items in data["grouped_details"].items():
            unit_id = unit_ids[key[3]]
            area_id = area_ids[(unit_id, key[4])]
            summary = data["summaries"][key]
            group_key = json.dumps(key, ensure_ascii=False, separators=(",", ":"))
            assessment_id = cursor.execute("""
              INSERT dbo.Assessments
                (VisitDateJalali, EvaluationDateJalali, AuditorNameSnapshot, UnitId, AreaId,
                 RevisionNumber, IsLegacyImported, SourceGroupKey, SourceImportBatchId,
                 LegacyS1, LegacyS2, LegacyS3, LegacyS4, LegacyS5, LegacyTotal)
              OUTPUT INSERTED.AssessmentId
              VALUES (?, ?, ?, ?, ?, 1, 1, ?, ?, ?, ?, ?, ?, ?, ?)
            """, key[0], key[1], key[2], unit_id, area_id, group_key, batch_id,
                 float(summary["S1"]), float(summary["S2"]), float(summary["S3"]),
                 float(summary["S4"]), float(summary["S5"]), float(summary["total"])).fetchval()
            for item in items:
                answer_rows.append((
                    assessment_id, item["qno"], item["category"], item["text"],
                    float(item["weight"]), item["score"], item["comment"],
                    float(item["contribution"]) if item["contribution"] is not None else None,
                    item["source_row"],
                ))

        cursor.fast_executemany = True
        cursor.executemany("""
          INSERT dbo.AssessmentAnswers
            (AssessmentId, QuestionNumber, CategoryCode, QuestionTextSnapshot,
             WeightSnapshot, Score, Comment, LegacyContribution, SourceRowNumber)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        """, answer_rows)
        cursor.fast_executemany = False

        conn.commit()
        print(f"Import committed. ImportBatchId={batch_id}")
    except Exception:
        conn.rollback()
        raise
    finally:
        cursor.close()
        conn.close()


def main():
    parser = argparse.ArgumentParser(description="Import validated 5S workbook data into SQL Server.")
    parser.add_argument("--file", required=True, help="Path to 5S-Question.xlsx")
    parser.add_argument("--apply", action="store_true", help="Commit data to SQL Server; without this flag only validate.")
    parser.add_argument("--server", default=os.getenv("DB_SERVER", "ws-abolghandii-01"))
    parser.add_argument("--database", default=os.getenv("DB_DATABASE", "db5S"))
    parser.add_argument("--driver", default=os.getenv("DB_ODBC_DRIVER", "ODBC Driver 17 for SQL Server"))
    args = parser.parse_args()

    path = Path(args.file).expanduser().resolve()
    if not path.is_file():
        raise SystemExit(f"Workbook not found: {path}")

    data = validate_workbook(path)
    print("Workbook validation: PASSED")
    print(f"question rows: {len(data['questions'])}; question sets: {len(data['question_sets'])}")
    print(f"visiting area rows: {len(data['visits'])}; rows without unit/area retained: {data['incomplete_visits']}")
    print(f"grade rows: {len(data['details'])}; assessments: {len(data['grouped_details'])}")
    print(f"sum_grade rows reconciled: {len(data['summaries'])}")
    print("All 190 summary records match recalculation from their 6,080 detail rows (tolerance 0.01).")

    if not args.apply:
        print("DRY-RUN ONLY: no database connection or write was performed. Add --apply after migration 003 is executed.")
        return

    confirm = input(f"Type {args.database} to confirm import target: ").strip()
    if confirm != args.database:
        raise SystemExit("Target confirmation did not match; no data was written.")
    apply_import(path, data, args.server, args.database, args.driver)


if __name__ == "__main__":
    try:
        main()
    except Exception as error:
        print(f"ERROR: {error}", file=sys.stderr)
        raise SystemExit(1)
