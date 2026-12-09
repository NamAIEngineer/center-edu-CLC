"""Persisted daily-evaluation detail, criterion CRUD, and CAS proof."""
from __future__ import annotations

import json
import tempfile
import threading
import unittest
from pathlib import Path
from urllib.parse import urlencode

from app import create_server
from test_app import ApiClient, TEST_PASSWORD


class DailyEvaluationDetailTests(unittest.TestCase):
    def setUp(self) -> None:
        self.tmp = tempfile.TemporaryDirectory(prefix="center-edu-daily-evaluation-")
        self.server = create_server(Path(self.tmp.name) / "center.sqlite3", "127.0.0.1", 0)
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        self.thread.start()
        self.client = ApiClient(self.server)
        self.assertEqual(self.client.request("POST", "/api/auth/login", {"login": "admin", "password": TEST_PASSWORD})[0], 200)

    def tearDown(self) -> None:
        self.server.shutdown(); self.server.server_close(); self.server.service.close(); self.tmp.cleanup()

    def test_detail_criterion_crud_reload_and_delete_cas(self) -> None:
        status, created = self.client.request("POST", "/api/generated/screens", {"route": "/setup/daily-evaluation", "data": {"name": "TEST daily evaluation", "status": "Hoạt động", "course_ids": ["1"], "criteria": '[{"name":"Điểm danh","assessment_type":"Nhập điểm","max_value":10,"status":"Hoạt động"}]'}})
        self.assertEqual(status, 201, created)
        row = created["data"]
        self.assertEqual(row["data"]["criteria_count"], 1)
        listed = self.client.request("GET", "/api/generated/screens?route=%2Fsetup%2Fdaily-evaluation&q=TEST%20daily%20evaluation")[1]
        self.assertEqual(listed["data"]["records"][0]["data"]["course_count"], 1)
        token = {"version": row["version"], "updated_at": row["updated_at"], "full_body": True}
        status, updated = self.client.request("POST", f"/api/generated/screens/{row['id']}", {"route": "/setup/daily-evaluation", "data": {"name": "TEST daily evaluation", "status": "Hoạt động", "course_ids": ["1"], "criteria": '[{"name":"Điểm danh","assessment_type":"Nhập điểm","max_value":10,"status":"Đã khóa"},{"name":"Bài tập","assessment_type":"Bằng số","value":"Đạt","status":"Hoạt động"}]'}, **token})
        self.assertEqual(status, 200, updated)
        self.assertEqual(updated["data"]["data"]["criteria_count"], 2)
        stale_status, stale = self.client.request("POST", f"/api/generated/screens/{row['id']}", {"route": "/setup/daily-evaluation", "data": {"name": "stale", "criteria": "[]"}, **token})
        self.assertEqual(stale_status, 409, stale)
        self.assertEqual(stale["error"]["code"], "CONFLICT")
        current = updated["data"]
        query = urlencode({"route": "/setup/daily-evaluation", "version": current["version"], "updated_at": current["updated_at"]})
        self.assertEqual(self.client.request("DELETE", f"/api/generated/screens/{row['id']}?{query}")[0], 200)
        after = self.client.request("GET", "/api/generated/screens?route=%2Fsetup%2Fdaily-evaluation&q=TEST%20daily%20evaluation")[1]
        self.assertEqual(after["data"]["records"], [])

    def test_class_session_bulk_evaluation_publish_lock_and_reload(self) -> None:
        classroom = self.client.request("GET", "/api/classes")[1]["data"][0]
        session = self.client.request("GET", "/api/timetable")[1]["data"][0]
        student = self.client.request("GET", "/api/students")[1]["data"][0]
        admin = self.server.service.db.execute("SELECT id FROM users WHERE username='admin'").fetchone()
        self.server.service.db.execute(
            "INSERT INTO generated_screen_records(route,data_json,created_by) VALUES(?,?,?)",
            ("/setup/daily-evaluation", json.dumps({
                "name": "QA Listening rubric", "course_ids": [str(classroom["course_id"])],
                "criteria": json.dumps([{"name": "Nghe", "max_value": 40, "status": "Hoạt động"}]),
            }), admin["id"]),
        )
        self.server.service.db.commit()
        query = urlencode({"class_id": classroom["id"], "session_id": session["id"]})
        status, detail = self.client.request("GET", f"/api/evaluations?{query}")
        self.assertEqual(status, 200, detail)
        self.assertEqual(detail["data"]["criteria"], [{"key": "Nghe", "name": "Nghe", "max_score": 40.0}])
        self.assertEqual(detail["data"]["roster"][0]["student_id"], student["id"])
        self.assertEqual(detail["data"]["evaluated_count"], 0)

        status, saved = self.client.request("POST", "/api/evaluations", {
            "class_id": classroom["id"], "session_id": session["id"],
            "general_comment": "Tích cực tham gia hoạt động.",
            "evaluations": [{"student_id": student["id"], "criteria_scores": {"Nghe": 35}, "note": "Nghe hiểu tốt.", "status": "PUBLISHED"}],
        })
        self.assertEqual(status, 200, saved)
        self.assertEqual(saved["data"]["general_comment"], "Tích cực tham gia hoạt động.")
        self.assertEqual(saved["data"]["evaluated_count"], 1)
        self.assertEqual(saved["data"]["published_count"], 1)
        self.assertEqual(saved["data"]["roster"][0]["evaluation"]["criteria_scores"], {"Nghe": 35.0})
        self.assertEqual(saved["data"]["roster"][0]["evaluation"]["score"], 8.75)

        teacher = ApiClient(self.server)
        self.assertEqual(teacher.request("POST", "/api/auth/login", {"login": "teacher", "password": TEST_PASSWORD})[0], 200)
        status, locked = teacher.request("POST", "/api/evaluations", {
            "class_id": classroom["id"], "session_id": session["id"],
            "general_comment": "Ghi chú không được phép ghi đè.",
            "evaluations": [{"student_id": student["id"], "criteria_scores": {"Nghe": 30}, "note": "Sửa sau publish", "status": "PUBLISHED"}],
        })
        self.assertEqual(status, 403, locked)
        self.assertEqual(locked["error"]["code"], "PUBLISHED_EVALUATION_LOCKED")

        student_client = ApiClient(self.server)
        self.assertEqual(student_client.request("POST", "/api/auth/login", {"login": "student", "password": TEST_PASSWORD})[0], 200)
        student_status, student_view = student_client.request("GET", f"/api/evaluations?{query}")
        self.assertEqual(student_status, 200, student_view)
        self.assertEqual([row["student_id"] for row in student_view["data"]["roster"]], [student["id"]])
        student_write, student_denied = student_client.request("POST", "/api/evaluations", {
            "class_id": classroom["id"], "session_id": session["id"],
            "evaluations": [{"student_id": student["id"], "criteria_scores": {"Nghe": 30}, "status": "DRAFT"}],
        })
        self.assertEqual(student_write, 403, student_denied)

        staff_client = ApiClient(self.server)
        self.assertEqual(staff_client.request("POST", "/api/auth/login", {"login": "staff", "password": TEST_PASSWORD})[0], 200)
        staff_denied, _ = staff_client.request("POST", "/api/evaluations", {
            "class_id": classroom["id"], "session_id": session["id"], "evaluations": [],
        })
        self.assertEqual(staff_denied, 403, "staff without a training permission group cannot write evaluations")
        self.server.service.db.execute(
            "UPDATE users SET permissions_json=? WHERE username='staff'",
            (json.dumps(["Quản lý đào tạo"]),),
        )
        self.server.service.db.commit()
        manager_client = ApiClient(self.server)
        self.assertEqual(manager_client.request("POST", "/api/auth/login", {"login": "staff", "password": TEST_PASSWORD})[0], 200)
        manager_status, manager_view = manager_client.request("GET", f"/api/evaluations?{query}")
        self.assertEqual(manager_status, 200, manager_view)
        self.assertTrue(manager_view["data"]["can_edit_published"])
        manager_save, manager_result = manager_client.request("POST", "/api/evaluations", {
            "class_id": classroom["id"], "session_id": session["id"],
            "evaluations": [{"student_id": student["id"], "criteria_scores": {"Nghe": 37}, "note": "Quản lý cập nhật.", "status": "PUBLISHED"}],
        })
        self.assertEqual(manager_save, 200, manager_result)
        self.assertEqual(manager_result["data"]["roster"][0]["evaluation"]["score"], 9.25)

        reloaded = self.client.request("GET", f"/api/evaluations?{query}")[1]["data"]
        self.assertEqual(reloaded["general_comment"], "Tích cực tham gia hoạt động.")
        self.assertEqual(reloaded["roster"][0]["evaluation"]["note"], "Quản lý cập nhật.")
        self.assertEqual(reloaded["roster"][0]["evaluation"]["score"], 9.25)

        invalid_status, invalid = self.client.request("POST", "/api/evaluations", {
            "class_id": classroom["id"], "session_id": session["id"],
            "general_comment": "Không được lưu khi dữ liệu sai.",
            "evaluations": [{"student_id": student["id"], "criteria_scores": {"Nghe": 41}, "status": "DRAFT"}],
        })
        self.assertEqual(invalid_status, 400, invalid)
        self.assertEqual(self.client.request("GET", f"/api/evaluations?{query}")[1]["data"]["general_comment"], "Tích cực tham gia hoạt động.")


if __name__ == "__main__":
    unittest.main()
