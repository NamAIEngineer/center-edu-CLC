"""Stable report headers and populated values observed after demo scripts finish."""
import tempfile
import csv
import io
import unittest
from pathlib import Path

from app import CenterEduService


class ReportLiveColumnsTests(unittest.TestCase):
    def test_registration_date_filters_include_the_end_day_and_exclude_other_days(self):
        with tempfile.TemporaryDirectory(prefix="center-edu-report-register-date-") as root:
            service = CenterEduService(Path(root) / "center.sqlite3")
            try:
                db = service.db
                enrollment_count = db.execute("SELECT COUNT(*) FROM enrollments").fetchone()[0]
                self.assertGreater(enrollment_count, 0)
                db.execute("UPDATE enrollments SET enrolled_at='2026-11-30T23:59:59Z'")
                db.commit()

                same_day = service.report_engine_v2.run(
                    "/report/training/register_learning",
                    filters={"from_date": "2026-11-30", "to_date": "2026-11-30"},
                    limit=10000,
                )
                outside_day = service.report_engine_v2.run(
                    "/report/training/register_learning",
                    filters={"from_date": "2026-12-01", "to_date": "2026-12-01"},
                    limit=10000,
                )

                self.assertEqual(len(same_day["rows"]), enrollment_count)
                self.assertEqual(outside_day["rows"], [])
            finally:
                service.close()

    def test_registration_report_filters_by_class_and_branch(self):
        with tempfile.TemporaryDirectory(prefix="center-edu-report-register-class-") as root:
            service = CenterEduService(Path(root) / "center.sqlite3")
            try:
                db = service.db
                enrollment = db.execute(
                    "SELECT e.class_id,e.student_id,c.code FROM enrollments e JOIN classes c ON c.id=e.class_id "
                    "WHERE e.status='ENROLLED' ORDER BY e.id LIMIT 1"
                ).fetchone()
                self.assertIsNotNone(enrollment)
                db.execute(
                    "INSERT INTO classes(course_id,code,name,start_date,end_date,status) "
                    "SELECT course_id,?,?,start_date,end_date,status FROM classes WHERE id=?",
                    ("QA-REPORT-REGISTER-2", "QA report class", enrollment["class_id"]),
                )
                other_class_id = db.execute("SELECT id FROM classes WHERE code=?", ("QA-REPORT-REGISTER-2",)).fetchone()[0]
                db.execute(
                    "INSERT INTO enrollments(class_id,student_id,status,enrolled_at) VALUES(?,?,'ENROLLED','2026-12-09')",
                    (other_class_id, enrollment["student_id"]),
                )
                db.execute(
                    "INSERT INTO bm_branches(tenant_id,code,name,status) VALUES(1,'QA-REPORT','QA Report Branch','active')"
                )
                other_branch_id = db.execute("SELECT id FROM bm_branches WHERE code='QA-REPORT'").fetchone()[0]
                db.execute(
                    "INSERT INTO bm_entity_scopes(entity,entity_id,tenant_id,branch_id) VALUES('class',?,?,?)",
                    (other_class_id, 1, other_branch_id),
                )
                db.commit()

                by_class_id = service.report_engine_v2.run(
                    "/report/training/register_learning", filters={"filter_2": str(other_class_id)}, limit=10000,
                )
                by_class_code = service.report_engine_v2.run(
                    "/report/training/register_learning", filters={"filter_2": "QA-REPORT-REGISTER-2"}, limit=10000,
                )
                by_branch = service.report_engine_v2.run(
                    "/report/training/register_learning", filters={"filter_1": str(other_branch_id)}, limit=10000,
                )
                unknown_class = service.report_engine_v2.run(
                    "/report/training/register_learning", filters={"filter_2": "NO-SUCH-CLASS"}, limit=10000,
                )
                oversized_class_id = service.report_engine_v2.run(
                    "/report/training/register_learning", filters={"filter_2": "9" * 64}, limit=10000,
                )

                for result in (by_class_id, by_class_code, by_branch):
                    self.assertEqual([row["ma_lop"] for row in result["rows"]], ["QA-REPORT-REGISTER-2"])
                self.assertEqual(unknown_class["rows"], [])
                self.assertEqual(oversized_class_id["rows"], [])
            finally:
                service.close()

    def test_monthly_revenue_includes_december_in_ui_and_export(self):
        with tempfile.TemporaryDirectory(prefix="center-edu-report-december-") as root:
            service = CenterEduService(Path(root) / "center.sqlite3")
            try:
                for dimension, expected_count in (("center", 134), ("sale_team", 122), ("sale", 130)):
                    route = f"/report/finance/revenue_center/by_month/{dimension}/index"
                    result = service.report_engine_v2.run(route, filters={"year": "2026", "end_month": "12"})
                    columns = result["columns"]
                    self.assertEqual(len(columns), expected_count)
                    self.assertEqual([column["label"] for column in columns].count("Tháng 12"), 1)
                    csv_header = next(csv.reader(io.StringIO(service.report_engine_v2.export_csv(
                        route, filters={"year": "2026", "end_month": "12"}))))
                    self.assertEqual(len(csv_header), expected_count)
            finally:
                service.close()

    def test_registration_and_pause_reports_use_stable_demo_columns(self):
        with tempfile.TemporaryDirectory(prefix="center-edu-report-columns-") as root:
            service = CenterEduService(Path(root) / "center.sqlite3")
            try:
                db = service.db
                enrollment = db.execute("SELECT class_id FROM enrollments LIMIT 1").fetchone()
                self.assertIsNotNone(enrollment)
                db.execute("UPDATE classes SET start_date='2026-11-01' WHERE id=?", (enrollment["class_id"],))
                db.commit()
                register = service.report_engine_v2.run("/report/training/register_learning", limit=10000)
                self.assertEqual([column["label"] for column in register["columns"]], [
                    "No.", "Tên học viên", "Trường học", "Đã học/ Số buổi ghi danh",
                    "Số buổi đăng ký", "Ngày đăng ký học", "Lớp đăng ký", "Mã lớp",
                    "Khóa học đăng ký", "Trạng thái", "Ngày bắt đầu học", "Ngày kết thúc",
                ])
                self.assertIn("2026-11-01", [row["ngay_bat_au_hoc"] for row in register["rows"]])
                pause = service.report_engine_v2.run("/report/training/student_pause")
                self.assertEqual([column["label"] for column in pause["columns"]], [
                    "No.", "Tên học viên", "Số buổi đã học/ Số buổi ghi danh",
                    "Số buổi đăng ký", "Ngày đăng ký học", "Lớp đăng ký", "Mã lớp",
                    "Khóa học đăng ký", "Ngày bắt đầu học", "Ngày kết thúc",
                ])
            finally:
                service.close()
