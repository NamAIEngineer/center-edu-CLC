"""Customer feedback: weekly class creation and lossless lesson rescheduling."""
from __future__ import annotations

import json
import os
import sqlite3
import subprocess
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from app import AppError, CenterEduService, weekly_session_dates
from modules.permissions import route_allowed


class ClassWeeklyScheduleFeedbackTests(unittest.TestCase):
    def test_weekly_date_math_and_rejected_inputs(self):
        self.assertEqual(
            weekly_session_dates("2026-12-01", [1, 3], 5),
            ["2026-12-02", "2026-12-07", "2026-12-09", "2026-12-14", "2026-12-16"],
        )
        for days, count in (([], 3), ([1, 1], 3), ([0], 3), ([8], 3), ([True], 3), ([1], 0), ([1], 501)):
            with self.subTest(days=days, count=count), self.assertRaises(AppError):
                weekly_session_dates("2026-12-01", days, count)

    def test_workflow_session_ordinals_reschedule_history_and_restart(self):
        with tempfile.TemporaryDirectory(prefix="class-weekly-") as root:
            path = Path(root) / "center.sqlite3"
            service = CenterEduService(path)
            try:
                admin = service.db.execute("SELECT * FROM users WHERE username='admin'").fetchone()
                course_id = service.db.execute("SELECT id FROM courses ORDER BY id LIMIT 1").fetchone()[0]
                service.db.execute("UPDATE courses SET sessions_count=5 WHERE id=?", (course_id,))
                service.db.commit()
                result = service.create_class_workflow(admin, {
                    "course_id": course_id, "code": "FEEDBACK-WEEKLY", "name": "Feedback Weekly",
                    "start_date": "2026-12-01", "weekly_days": [1, 3],
                    "weekly_start_time": "18:30", "weekly_end_time": "20:00",
                    "sessions": [], "student_ids": [],
                })
                class_id = result["class"]["id"]
                self.assertEqual(result["class"]["end_date"], "2026-12-16")
                self.assertEqual([row["session_number"] for row in result["sessions"]], [1, 2, 3, 4, 5])
                self.assertEqual([row["session_date"] for row in result["sessions"]], weekly_session_dates("2026-12-01", [1, 3], 5))
                first_id = result["sessions"][0]["id"]
                student = service.db.execute("SELECT * FROM users WHERE role='STUDENT' LIMIT 1").fetchone()
                with self.assertRaises(AppError) as forbidden:
                    service.reschedule_timetable(student, first_id, {"session_date": "2026-12-03"})
                self.assertEqual(forbidden.exception.status, 403)
                moved = service.reschedule_timetable(admin, first_id, {"session_date": "2026-12-03"})
                self.assertEqual(moved["cancelled"]["id"], first_id)
                self.assertEqual(moved["cancelled"]["status"], "CANCELLED")
                self.assertEqual(moved["replacement"]["session_number"], 1)
                self.assertNotEqual(moved["replacement"]["id"], first_id)
                self.assertEqual(len(service.class_sessions(admin, class_id)), 6)
                with self.assertRaises(AppError) as context:
                    service.reschedule_timetable(admin, first_id, {"session_date": "2026-12-04"})
                self.assertEqual(context.exception.code, "SESSION_NOT_SCHEDULED")
                added = service.add_timetable(admin, {"class_id": class_id, "session_date": "2026-12-18", "start_time": "18:30", "end_time": "20:00"})
                self.assertEqual(added["session_number"], 6)
                self.assertEqual(service.class_detail(class_id, admin)["end_date"], "2026-12-18")
                self.assertEqual(service.cancel_timetable(admin, added["id"])["status"], "CANCELLED")
                self.assertEqual(service.class_detail(class_id, admin)["end_date"], "2026-12-16")
                replacement = service.add_timetable(admin, {"class_id": class_id, "session_number": 6, "session_date": "2026-12-19", "start_time": "18:30", "end_time": "20:00"})
                self.assertEqual(replacement["session_number"], 6)
                self.assertEqual(service.class_detail(class_id, admin)["end_date"], "2026-12-19")
                edited = service.update_class(admin, class_id, {"end_date": "2026-12-31", "version": service.class_detail(class_id, admin)["version"]})
                self.assertEqual(edited["end_date"], "2026-12-19")
                with self.assertRaises(AppError) as unavailable:
                    service.add_timetable(admin, {"class_id": class_id, "session_number": 6, "session_date": "2026-12-20", "start_time": "18:30", "end_time": "20:00"})
                self.assertEqual(unavailable.exception.code, "SESSION_NUMBER_UNAVAILABLE")
            finally:
                service.close()
            reopened = CenterEduService(path)
            try:
                admin = reopened.db.execute("SELECT * FROM users WHERE username='admin'").fetchone()
                history = reopened.class_sessions(admin, class_id)
                self.assertEqual(len(history), 8)
                self.assertEqual(sum(row["status"] == "CANCELLED" for row in history), 2)
                self.assertEqual([row["session_number"] for row in history].count(1), 2)
                self.assertEqual([row["session_number"] for row in history].count(6), 2)
            finally:
                reopened.close()

    def test_invalid_weekly_payload_is_atomic_and_role_checked(self):
        with tempfile.TemporaryDirectory(prefix="class-weekly-invalid-") as root:
            service = CenterEduService(Path(root) / "center.sqlite3")
            try:
                admin = service.db.execute("SELECT * FROM users WHERE username='admin'").fetchone()
                course_id = service.db.execute("SELECT id FROM courses ORDER BY id LIMIT 1").fetchone()[0]
                service.db.execute("UPDATE courses SET sessions_count=3 WHERE id=?", (course_id,))
                service.db.commit()
                base = {"course_id": course_id, "code": "INVALID-WEEKLY", "name": "Invalid Weekly", "start_date": "2026-12-01", "weekly_days": [1, 3], "weekly_start_time": "18:30", "weekly_end_time": "20:00", "sessions": []}
                before = service.db.execute("SELECT COUNT(*) FROM classes").fetchone()[0]
                for changes in ({"weekly_days": [1, 1]}, {"weekly_end_time": "17:00"}, {"sessions": [{"session_date": "2026-12-02"}]}):
                    with self.subTest(changes=changes), self.assertRaises(AppError):
                        service.create_class_workflow(admin, {**base, **changes})
                self.assertEqual(service.db.execute("SELECT COUNT(*) FROM classes").fetchone()[0], before)
            finally:
                service.close()

    def test_class_create_requires_daily_evaluation_or_course_default(self):
        with tempfile.TemporaryDirectory(prefix="class-daily-evaluation-required-") as root:
            service = CenterEduService(Path(root) / "center.sqlite3")
            try:
                admin = service.db.execute("SELECT * FROM users WHERE username='admin'").fetchone()
                course = service.add_course(admin, {
                    "code": "QA-NO-DAILY-EVALUATION", "name": "QA no evaluation", "sessions_count": 3,
                })
                before = service.db.execute("SELECT COUNT(*) FROM classes").fetchone()[0]
                with self.assertRaises(AppError) as missing:
                    service.create_class_workflow(admin, {
                        "course_id": course["id"], "code": "QA-CLASS-NO-EVALUATION", "sessions": [],
                    })
                self.assertEqual(missing.exception.code, "VALIDATION_ERROR")
                self.assertIn("bài đánh giá hàng ngày", missing.exception.message)
                self.assertEqual(service.db.execute("SELECT COUNT(*) FROM classes").fetchone()[0], before)

                configured = service.add_course(admin, {
                    "code": "QA-COURSE-DEFAULT-EVALUATION", "name": "QA evaluation default",
                    "sessions_count": 3, "daily_evaluation": "Đánh giá chuẩn QA",
                })
                before_configured_class = service.db.execute("SELECT COUNT(*) FROM classes").fetchone()[0]
                with self.assertRaises(AppError) as blank_selection:
                    service.create_class_workflow(admin, {
                        "course_id": configured["id"], "code": "QA-CLASS-EXPLICITLY-BLANK",
                        "daily_evaluation": "", "sessions": [],
                    })
                self.assertEqual(blank_selection.exception.code, "VALIDATION_ERROR")
                self.assertEqual(
                    service.db.execute("SELECT COUNT(*) FROM classes").fetchone()[0],
                    before_configured_class,
                )
                saved = service.create_class_workflow(admin, {
                    "course_id": configured["id"], "code": "QA-CLASS-DEFAULT-EVALUATION", "sessions": [],
                })
                self.assertEqual(saved["class"]["daily_evaluation"], "Đánh giá chuẩn QA")
            finally:
                service.close()

    def test_browser_payload_preview_matches_server(self):
        module = Path(__file__).parents[1] / "static/modules/training_routes.js"
        script = f"""import {{weeklyScheduleDates,classWorkflowPayload}} from {json.dumps(module.as_uri())};
const dates=weeklyScheduleDates('2026-12-01',[1,3],5);
if(JSON.stringify(dates)!==JSON.stringify(['2026-12-02','2026-12-07','2026-12-09','2026-12-14','2026-12-16'])) process.exit(1);
const body=classWorkflowPayload({{course_id:1,name:'Lớp A',code:'CLASS-A',open_at:'2026-12-01',weekly_days:[1,3],weekly_start_time:'18:30',weekly_end_time:'20:00'}});
if(body.name!=='Lớp A'||body.code!=='CLASS-A'||body.weekly_days.length!==2||body.sessions.length) process.exit(2);
const automaticCode=classWorkflowPayload({{course_id:1,name:'Lớp B'}});
if(automaticCode.name!=='Lớp B'||automaticCode.code!=='LỚP B') process.exit(3);
"""
        result = subprocess.run(["node", "--input-type=module", "-e", script], capture_output=True, text=True)
        self.assertEqual(result.returncode, 0, result.stderr)

    def test_branch_manager_can_reach_class_create_form(self):
        self.assertTrue(route_allowed("BRANCH_MANAGER", "/training/class/create"))
        self.assertFalse(route_allowed("BRANCH_MANAGER", "/center/teacher"))

    def test_clean_production_mode_database_keeps_weekly_class_after_restart(self):
        with tempfile.TemporaryDirectory(prefix="class-weekly-production-") as root:
            path = Path(root) / "production.sqlite3"
            with patch.dict(os.environ, {"CENTER_EDU_ADMIN_PASSWORD": "disposable-test-password-2026"}):
                service = CenterEduService(path, production=True,
                                           production_initial_branch_code="QA",
                                           production_initial_branch_name="QA Branch")
                try:
                    admin = service.db.execute("SELECT * FROM users WHERE username='admin'").fetchone()
                    course = service.add_course(admin, {
                        "code": "QA-COURSE", "name": "QA Course", "sessions_count": 3,
                        "daily_evaluation": "QA daily evaluation",
                    })
                    created = service.create_class_workflow(admin, {
                        "course_id": course["id"], "code": "QA-CLASS", "name": "QA Class",
                        "start_date": "2026-12-01", "weekly_days": [2, 4],
                        "weekly_start_time": "09:00", "weekly_end_time": "10:00",
                        "sessions": [],
                    })
                    class_id = created["class"]["id"]
                    self.assertEqual(created["class"]["end_date"], "2026-12-08")
                finally:
                    service.close()
                reopened = CenterEduService(path, production=True)
                try:
                    admin = reopened.db.execute("SELECT * FROM users WHERE username='admin'").fetchone()
                    self.assertEqual(len(reopened.class_sessions(admin, class_id)), 3)
                    self.assertEqual(reopened.class_detail(class_id, admin)["end_date"], "2026-12-08")
                finally:
                    reopened.close()

    def test_legacy_null_ordinals_are_backfilled_once(self):
        with tempfile.TemporaryDirectory(prefix="class-ordinal-migration-") as root:
            path = Path(root) / "legacy.sqlite3"
            service = CenterEduService(path)
            try:
                admin = service.db.execute("SELECT * FROM users WHERE username='admin'").fetchone()
                course_id = service.db.execute("SELECT id FROM courses ORDER BY id LIMIT 1").fetchone()[0]
                result = service.create_class_workflow(admin, {
                    "course_id": course_id, "code": "LEGACY-ORDINAL", "name": "Legacy Ordinal",
                    "sessions": [
                        {"session_date": "2026-12-01", "start_time": "09:00", "end_time": "10:00"},
                        {"session_date": "2026-12-03", "start_time": "09:00", "end_time": "10:00"},
                    ],
                })
                class_id = result["class"]["id"]
                service.db.execute("UPDATE timetable_sessions SET session_number=NULL WHERE class_id=?", (class_id,))
                service.db.commit()
            finally:
                service.close()
            for _ in range(2):
                reopened = CenterEduService(path)
                try:
                    admin = reopened.db.execute("SELECT * FROM users WHERE username='admin'").fetchone()
                    self.assertEqual([row["session_number"] for row in reopened.class_sessions(admin, class_id)], [1, 2])
                finally:
                    reopened.close()

    def test_legacy_schema_without_session_number_is_migrated(self):
        with tempfile.TemporaryDirectory(prefix="class-legacy-column-") as root:
            path = Path(root) / "legacy.sqlite3"
            service = CenterEduService(path)
            try:
                admin = service.user_by_login("admin")
                course_id = service.db.execute("SELECT id FROM courses ORDER BY id LIMIT 1").fetchone()[0]
                result = service.create_class_workflow(admin, {
                    "course_id": course_id, "code": "LEGACY-COLUMN", "name": "Legacy Column",
                    "sessions": [
                        {"session_date": "2026-12-01", "start_time": "09:00", "end_time": "10:00"},
                        {"session_date": "2026-12-03", "start_time": "09:00", "end_time": "10:00"},
                    ],
                })
                class_id = result["class"]["id"]
            finally:
                service.close()
            legacy = sqlite3.connect(path)
            try:
                legacy.execute("ALTER TABLE timetable_sessions DROP COLUMN session_number")
                legacy.commit()
                self.assertNotIn("session_number", [row[1] for row in legacy.execute("PRAGMA table_info(timetable_sessions)")])
            finally:
                legacy.close()
            upgraded = CenterEduService(path)
            try:
                admin = upgraded.user_by_login("admin")
                self.assertEqual([row["session_number"] for row in upgraded.class_sessions(admin, class_id)], [1, 2])
                self.assertEqual(upgraded.db.execute("PRAGMA integrity_check").fetchone()[0], "ok")
            finally:
                upgraded.close()


if __name__ == "__main__":
    unittest.main()
