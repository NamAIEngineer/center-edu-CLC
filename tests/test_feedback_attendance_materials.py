"""Customer feedback A4: attendance homework state and grouped material CRUD."""
from __future__ import annotations

import sqlite3
import json
import tempfile
import threading
import unittest
from pathlib import Path
from urllib.parse import quote, urlencode

from app import connect, create_server
from test_app import ApiClient, TEST_PASSWORD


class FeedbackAttendanceMaterialsTests(unittest.TestCase):
    def setUp(self) -> None:
        self.tmp = tempfile.TemporaryDirectory(prefix="center-edu-feedback-a4-")
        self.server = create_server(Path(self.tmp.name) / "test.sqlite3", "127.0.0.1", 0)
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        self.thread.start()
        self.admin = ApiClient(self.server)
        self.assertEqual(self.admin.request("POST", "/api/auth/login", {"login": "admin", "password": TEST_PASSWORD})[0], 200)

    def tearDown(self) -> None:
        self.server.shutdown()
        self.server.server_close()
        self.server.service.close()
        self.tmp.cleanup()

    def test_attendance_completion_create_edit_reload_and_legacy_write(self) -> None:
        classroom = self.admin.request("GET", "/api/classes")[1]["data"][0]
        student = self.admin.request("GET", "/api/students?q=Demo%20Student")[1]["data"][0]
        base = {"class_id": classroom["id"], "student_id": student["id"], "session_date": "2026-12-03", "status": "PRESENT"}
        status, created = self.admin.request("POST", "/api/attendance", {**base, "homework_completion": "NONE"})
        self.assertEqual(status, 200, created)
        self.assertEqual(created["data"]["homework_completion"], "NONE")
        query = urlencode({"class_id": classroom["id"], "date_from": "2026-12-03", "date_to": "2026-12-03"})
        for value in ("PARTIAL", "COMPLETE"):
            status, changed = self.admin.request("POST", "/api/attendance", {**base, "homework_completion": value})
            self.assertEqual(status, 200, changed)
            self.assertEqual(changed["data"]["homework_completion"], value)
            listed = self.admin.request("GET", f"/api/attendance?{query}")[1]["data"]
            self.assertEqual(next(row for row in listed if row["student_id"] == student["id"])["homework_completion"], value)
        status, legacy = self.admin.request("POST", "/api/attendance", {**base, "status": "LATE"})
        self.assertEqual(status, 200, legacy)
        self.assertEqual(legacy["data"]["homework_completion"], "COMPLETE")
        status, invalid = self.admin.request("POST", "/api/attendance", {**base, "homework_completion": "EVERYTHING"})
        self.assertEqual(status, 400, invalid)
        self.assertEqual(invalid["error"]["code"], "VALIDATION_ERROR")
        self.assertEqual(self.admin.request("GET", f"/api/attendance?{query}")[1]["data"][0]["homework_completion"], "COMPLETE")
        self.assertEqual(self.admin.request("GET", "/api/homework")[0], 200)

    def test_materials_preserve_legacy_routes_and_support_crud(self) -> None:
        topic = "/training/elearn/topic"
        entrance = "/training/elearn/exam_first_test"
        admin_id = self.server.service.db.execute("SELECT id FROM users WHERE username='admin'").fetchone()[0]
        for route, name in ((topic, "TEST A4 historical topic"), (entrance, "TEST A4 historical entrance")):
            self.server.service.db.execute(
                "INSERT INTO generated_screen_records(route,data_json,created_by) VALUES(?,?,?)",
                (route, json.dumps({"name": name}), admin_id),
            )
        self.server.service.db.commit()
        historical_topic = self.admin.request("GET", f"/api/generated/screens?route={quote(topic, safe='')}")[1]["data"]["records"]
        historical_entrance = self.admin.request("GET", f"/api/generated/screens?route={quote(entrance, safe='')}")[1]["data"]["records"]
        self.assertTrue(historical_topic and historical_entrance)
        self.assertTrue(all(row["data"].get("name") for row in historical_topic + historical_entrance))
        created_rows = []
        for route, category in ((topic, "STARTER"), (entrance, "ENTRANCE")):
            status, response = self.admin.request("POST", "/api/generated/screens", {
                "route": route,
                "data": {"name": f"TEST A4 {category}", "category": category, "subject": "English", "status": "Đang dùng", "material_url": "https://example.com/document"},
            })
            self.assertEqual(status, 201, response)
            created_rows.append(response["data"])
            listing = self.admin.request("GET", f"/api/generated/screens?route={quote(route, safe='')}")[1]["data"]["records"]
            self.assertTrue(any(row["id"] == response["data"]["id"] and row["data"]["category"] == category for row in listing))
        row = created_rows[0]
        status, changed = self.admin.request("POST", f"/api/generated/screens/{row['id']}", {
            "route": topic, "data": {**row["data"], "category": "MOVERS"},
            "version": row["version"], "updated_at": row["updated_at"], "full_body": True,
        })
        self.assertEqual(status, 200, changed)
        self.assertEqual(changed["data"]["data"]["category"], "MOVERS")
        for row in (changed["data"], created_rows[1]):
            query = urlencode({"route": row["route"], "version": row["version"]})
            self.assertEqual(self.admin.request("DELETE", f"/api/generated/screens/{row['id']}?{query}")[0], 200)
            listing = self.admin.request("GET", f"/api/generated/screens?route={quote(row['route'], safe='')}")[1]["data"]["records"]
            self.assertFalse(any(item["id"] == row["id"] for item in listing))

    def test_material_validation_and_role_boundary(self) -> None:
        route = "/training/elearn/topic"
        for data in ({"name": "TEST A4 bad category", "category": "UNKNOWN"},
                     {"name": "TEST A4 bad URL", "category": "IELTS", "material_url": "javascript:alert(1)"}):
            status, response = self.admin.request("POST", "/api/generated/screens", {"route": route, "data": data})
            self.assertEqual(status, 400, response)
            self.assertEqual(response["error"]["code"], "VALIDATION_ERROR")
        teacher = ApiClient(self.server)
        self.assertEqual(teacher.request("POST", "/api/auth/login", {"login": "teacher", "password": TEST_PASSWORD})[0], 200)
        status, response = teacher.request("POST", "/api/generated/screens", {"route": route, "data": {"name": "TEST A4 forbidden"}})
        self.assertEqual(status, 403, response)


class AttendanceMigrationTests(unittest.TestCase):
    def test_existing_rows_survive_additive_homework_column(self) -> None:
        with tempfile.TemporaryDirectory(prefix="center-edu-feedback-a4-migrate-") as root:
            path = Path(root) / "old.sqlite3"
            old = sqlite3.connect(path)
            old.execute("CREATE TABLE attendance (id INTEGER PRIMARY KEY, class_id INTEGER, student_id INTEGER, session_date TEXT, status TEXT, note TEXT, marked_by INTEGER, created_at TEXT, updated_at TEXT)")
            old.execute("INSERT INTO attendance VALUES (1, 1, 1, '2026-11-01', 'PRESENT', 'historical', 1, '2026-11-01', '2026-11-01')")
            old.commit(); old.close()
            db = connect(path)
            row = db.execute("SELECT note,homework_completion FROM attendance WHERE id=1").fetchone()
            self.assertEqual((row["note"], row["homework_completion"]), ("historical", ""))
            db.close()


if __name__ == "__main__":
    unittest.main()
