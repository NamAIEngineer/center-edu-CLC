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
        self.assertEqual(legacy["data"]["homework_status"], "COMPLETED")
        status, old_contract = self.admin.request("POST", "/api/attendance", {
            **base, "homework_status": "NOT_DONE",
        })
        self.assertEqual(status, 200, old_contract)
        self.assertEqual(old_contract["data"]["homework_completion"], "NONE")
        self.assertEqual(old_contract["data"]["homework_status"], "NOT_DONE")
        status, invalid = self.admin.request("POST", "/api/attendance", {**base, "homework_completion": "EVERYTHING"})
        self.assertEqual(status, 400, invalid)
        self.assertEqual(invalid["error"]["code"], "VALIDATION_ERROR")
        self.assertEqual(self.admin.request("GET", f"/api/attendance?{query}&homework_status=NOT_DONE")[1]["data"][0]["homework_completion"], "NONE")
        self.assertEqual(self.admin.request("GET", f"/api/attendance?{query}&homework_status=NONE")[1]["data"][0]["homework_status"], "NOT_DONE")
        self.assertEqual(self.admin.request("POST", "/api/attendance", {
            **base, "homework_status": "COMPLETED", "homework_completion": "NONE",
        })[0], 400, "conflicting old/new homework fields must not silently diverge")
        self.assertEqual(self.admin.request("GET", "/api/homework")[0], 200)

    def test_session_assigned_teacher_attendance_scope_and_departure(self) -> None:
        primary = self.admin.request("POST", "/api/teachers", {
            "full_name": "A10 primary teacher", "username": "a10_primary_teacher",
            "email": "a10-primary@example.test", "password": "a10-test-password",
        })[1]["data"]
        assigned = self.admin.request("POST", "/api/teachers", {
            "full_name": "A10 session teacher", "username": "a10_session_teacher",
            "email": "a10-session@example.test", "password": "a10-test-password",
        })[1]["data"]
        classroom = self.admin.request("GET", "/api/classes")[1]["data"][0]
        student = self.admin.request("GET", "/api/students?q=Demo%20Student")[1]["data"][0]
        db = self.server.service.db
        db.execute("UPDATE classes SET teacher_id=? WHERE id=?", (primary["id"], classroom["id"]))
        db.execute(
            "INSERT INTO enrollments(class_id,student_id,status) VALUES(?,?,'ENROLLED') "
            "ON CONFLICT(class_id,student_id) DO UPDATE SET status='ENROLLED'",
            (classroom["id"], student["id"]),
        )
        db.execute(
            "INSERT INTO timetable_sessions(class_id,session_number,session_date,start_time,end_time,room,teacher_id,status) "
            "VALUES(?,1,'2026-12-08','09:00','10:00','A10 Room',?,'SCHEDULED')",
            (classroom["id"], assigned["id"]),
        )
        assigned_session_id = db.execute("SELECT last_insert_rowid()").fetchone()[0]
        db.execute(
            "INSERT INTO timetable_sessions(class_id,session_number,session_date,start_time,end_time,room,teacher_id,status) "
            "VALUES(?,2,'2026-12-09','09:00','10:00','A10 Room',?,'CANCELLED')",
            (classroom["id"], assigned["id"]),
        )
        cancelled_session_id = db.execute("SELECT last_insert_rowid()").fetchone()[0]
        db.commit()

        teacher = ApiClient(self.server)
        self.assertEqual(teacher.request("POST", "/api/auth/login", {
            "login": "a10_session_teacher", "password": "a10-test-password",
        })[0], 200)
        class_ids = {row["id"] for row in teacher.request("GET", "/api/classes")[1]["data"]}
        self.assertIn(classroom["id"], class_ids, "session-assigned teacher can select the class")
        sessions = teacher.request("GET", f"/api/classes/{classroom['id']}/sessions")[1]["data"]
        self.assertEqual({row["id"] for row in sessions}, {assigned_session_id, cancelled_session_id})
        self.assertEqual({row["teacher_id"] for row in sessions}, {assigned["id"]})
        roster_url = f"/api/classes/{classroom['id']}/students?status=ENROLLED&session_date=2026-12-08"
        self.assertEqual(teacher.request("GET", roster_url)[0], 200)
        roster = teacher.request("GET", roster_url)[1]["data"]["rows"]
        self.assertIn(student["id"], {row["student_id"] for row in roster})
        self.assertEqual(self.admin.request("POST", "/api/attendance", {
            "class_id": classroom["id"], "student_id": student["id"],
            "session_date": "2026-12-10", "status": "ABSENT",
        })[0], 200)

        body = {
            "class_id": classroom["id"], "student_id": student["id"],
            "session_date": "2026-12-08", "status": "PRESENT", "homework_status": "PARTIAL",
        }
        status, saved = teacher.request("POST", "/api/attendance", body)
        self.assertEqual(status, 200, saved)
        self.assertEqual((saved["data"]["homework_status"], saved["data"]["homework_completion"]), ("PARTIAL", "PARTIAL"))
        filtered = teacher.request("GET", f"/api/attendance?class_id={classroom['id']}&date_from=2026-12-08&date_to=2026-12-08&homework_status=PARTIAL")[1]["data"]
        self.assertEqual(len(filtered), 1)
        self.assertEqual(filtered[0]["student_id"], student["id"])
        outside_date = teacher.request("GET", f"/api/attendance?class_id={classroom['id']}&date_from=2026-12-10&date_to=2026-12-10")[1]["data"]
        self.assertEqual(outside_date, [], "session teacher cannot read another date in the same class")
        self.assertEqual(teacher.request("GET", f"/api/attendance/departure?class_id={classroom['id']}&timetable_id={assigned_session_id}")[1]["data"][0]["student_id"], student["id"])
        status, departure = teacher.request("POST", "/api/attendance/departure", {
            "class_id": classroom["id"], "timetable_id": assigned_session_id,
            "student_id": student["id"], "departure_status": "RETURNED",
        })
        self.assertEqual(status, 200, departure)
        self.assertEqual(departure["data"]["departure_status"], "RETURNED")

        for path, request_body in (
            (roster_url.replace("2026-12-08", "2026-12-10"), None),
            ("/api/attendance", {**body, "session_date": "2026-12-10"}),
            ("/api/attendance", {**body, "session_date": "2026-12-09"}),
        ):
            status, denied = teacher.request("GET" if request_body is None else "POST", path, request_body)
            self.assertEqual(status, 403, denied)
        status, denied_departure = teacher.request("POST", "/api/attendance/departure", {
            "class_id": classroom["id"], "timetable_id": cancelled_session_id,
            "student_id": student["id"], "departure_status": "RETURNED",
        })
        self.assertEqual(status, 409, denied_departure)

        primary_client = ApiClient(self.server)
        self.assertEqual(primary_client.request("POST", "/api/auth/login", {
            "login": "a10_primary_teacher", "password": "a10-test-password",
        })[0], 200)
        status, primary_mark = primary_client.request("POST", "/api/attendance", {
            **body, "session_date": "2026-12-10", "status": "LATE",
        })
        self.assertEqual(status, 200, primary_mark)
        self.assertEqual(primary_mark["data"]["status"], "LATE")

    def test_attendance_departure_tracks_only_arrived_students_for_selected_session(self) -> None:
        classroom = self.admin.request("GET", "/api/classes")[1]["data"][0]
        student = self.admin.request("GET", "/api/students?q=Demo%20Student")[1]["data"][0]
        sessions = self.admin.request("GET", f"/api/classes/{classroom['id']}/sessions")[1]["data"]
        session = next(item for item in sessions if item["status"] != "CANCELLED")
        scope = {"class_id": classroom["id"], "timetable_id": session["id"]}

        self.assertEqual(self.admin.request("GET", f"/api/attendance/departure?class_id={classroom['id']}&timetable_id={session['id']}")[1]["data"], [])
        status, created = self.admin.request("POST", "/api/attendance", {
            "class_id": classroom["id"], "student_id": student["id"],
            "session_date": session["session_date"], "status": "PRESENT",
        })
        self.assertEqual(status, 200, created)
        listed = self.admin.request("GET", f"/api/attendance/departure?class_id={classroom['id']}&timetable_id={session['id']}")[1]["data"]
        self.assertEqual(len(listed), 1)
        self.assertEqual(listed[0]["departure_status"], "UNKNOWN")

        status, marked = self.admin.request("POST", "/api/attendance/departure", {
            **scope, "student_id": student["id"], "departure_status": "RETURNED",
        })
        self.assertEqual(status, 200, marked)
        self.assertEqual(marked["data"]["departure_status"], "RETURNED")
        self.assertEqual(marked["data"]["departure_marked_by"], self.server.service.db.execute(
            "SELECT id FROM users WHERE username='admin'",
        ).fetchone()["id"])
        self.assertEqual(self.admin.request("GET", f"/api/attendance/departure?class_id={classroom['id']}&timetable_id={session['id']}")[1]["data"][0]["departure_status"], "RETURNED")

        status, invalid = self.admin.request("POST", "/api/attendance/departure", {
            **scope, "student_id": student["id"], "departure_status": "MISSING",
        })
        self.assertEqual(status, 400, invalid)
        status, absent = self.admin.request("POST", "/api/attendance", {
            "class_id": classroom["id"], "student_id": student["id"],
            "session_date": session["session_date"], "status": "ABSENT",
        })
        self.assertEqual(status, 200, absent)
        self.assertEqual(absent["data"]["departure_status"], "UNKNOWN")
        self.assertIsNone(absent["data"]["departure_marked_at"])
        self.assertEqual(self.admin.request("GET", f"/api/attendance/departure?class_id={classroom['id']}&timetable_id={session['id']}")[1]["data"], [])
        status, rejected = self.admin.request("POST", "/api/attendance/departure", {
            **scope, "student_id": student["id"], "departure_status": "RETURNED",
        })
        self.assertEqual(status, 409, rejected)
        self.assertEqual(rejected["error"]["code"], "ATTENDANCE_NOT_ELIGIBLE")

        other_session = next((item for item in sessions if item["id"] != session["id"]), None)
        if other_session is not None:
            status, mismatch = self.admin.request("POST", "/api/attendance/departure", {
                "class_id": classroom["id"], "timetable_id": other_session["id"],
                "student_id": student["id"], "departure_status": "RETURNED",
            })
            self.assertEqual(status, 409, mismatch)
            self.assertEqual(mismatch["error"]["code"], "ATTENDANCE_NOT_ELIGIBLE")

    def test_student_cannot_read_or_write_departure_attendance(self) -> None:
        classroom = self.admin.request("GET", "/api/classes")[1]["data"][0]
        session = self.admin.request("GET", f"/api/classes/{classroom['id']}/sessions")[1]["data"][0]
        student = ApiClient(self.server)
        self.assertEqual(student.request("POST", "/api/auth/login", {
            "login": "student", "password": TEST_PASSWORD,
        })[0], 200)
        query = f"class_id={classroom['id']}&timetable_id={session['id']}"
        self.assertEqual(student.request("GET", f"/api/attendance/departure?{query}")[0], 403)
        self.assertEqual(student.request("POST", "/api/attendance/departure", {
            "class_id": classroom["id"], "timetable_id": session["id"],
            "student_id": 1, "departure_status": "RETURNED",
        })[0], 403)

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
            row = db.execute("SELECT note,homework_completion,departure_status,departure_marked_by,departure_marked_at FROM attendance WHERE id=1").fetchone()
            self.assertEqual((row["note"], row["homework_completion"], row["departure_status"], row["departure_marked_by"], row["departure_marked_at"]), ("historical", "", "UNKNOWN", None, None))
            db.close()

    def test_root_homework_statuses_migrate_without_changing_attendance_status(self) -> None:
        with tempfile.TemporaryDirectory(prefix="center-edu-feedback-a4-root-migrate-") as root:
            path = Path(root) / "root.sqlite3"
            old = sqlite3.connect(path)
            old.execute("CREATE TABLE attendance (id INTEGER PRIMARY KEY, class_id INTEGER, student_id INTEGER, session_date TEXT, status TEXT, homework_status TEXT NOT NULL DEFAULT 'NOT_MARKED', note TEXT, marked_by INTEGER, created_at TEXT, updated_at TEXT)")
            rows = [
                (1, 1, 1, "2026-11-01", "PRESENT", "NOT_MARKED", "h1", 1, "2026-11-01", "2026-11-01"),
                (2, 1, 2, "2026-11-02", "ABSENT", "NOT_DONE", "h2", 1, "2026-11-02", "2026-11-02"),
                (3, 1, 3, "2026-11-03", "LATE", "PARTIAL", "h3", 1, "2026-11-03", "2026-11-03"),
                (4, 1, 4, "2026-11-04", "EXCUSED", "COMPLETED", "h4", 1, "2026-11-04", "2026-11-04"),
            ]
            old.executemany("INSERT INTO attendance VALUES(?,?,?,?,?,?,?,?,?,?)", rows)
            old.commit(); old.close()
            db = connect(path)
            migrated = db.execute("SELECT status,homework_status,homework_completion,note FROM attendance ORDER BY id").fetchall()
            self.assertEqual([tuple(row) for row in migrated], [
                ("PRESENT", "NOT_MARKED", "", "h1"),
                ("ABSENT", "NOT_DONE", "NONE", "h2"),
                ("LATE", "PARTIAL", "PARTIAL", "h3"),
                ("EXCUSED", "COMPLETED", "COMPLETE", "h4"),
            ])
            db.close()


if __name__ == "__main__":
    unittest.main()
