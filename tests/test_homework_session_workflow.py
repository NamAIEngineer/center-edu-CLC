"""Session based homework submission, scoring, comments and access scope."""
from __future__ import annotations

import base64
import tempfile
import threading
import unittest
from pathlib import Path
from urllib.parse import urlencode

from app import create_server, password_hash
from test_app import ApiClient, TEST_PASSWORD


class HomeworkSessionWorkflowTests(unittest.TestCase):
    def setUp(self) -> None:
        self.tmp = tempfile.TemporaryDirectory(prefix="center-edu-homework-session-")
        self.server = create_server(Path(self.tmp.name) / "test.sqlite3", "127.0.0.1", 0)
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        self.thread.start()
        self.admin = ApiClient(self.server)
        self.assertEqual(self.admin.request("POST", "/api/auth/login", {
            "login": "admin", "password": TEST_PASSWORD,
        })[0], 200)
        self.db = self.server.service.db
        self.class_id = int(self.admin.request("GET", "/api/classes")[1]["data"][0]["id"])
        course = self.db.execute("SELECT course_id FROM classes WHERE id=?", (self.class_id,)).fetchone()
        self.assertIsNotNone(course)
        self.course_id = int(course["course_id"])

        self.teacher_id = self._add_user("test_homework_teacher", "TEACHER", "Homework Teacher")
        self.other_teacher_id = self._add_user("test_homework_other_teacher", "TEACHER", "Other Homework Teacher")
        self.student_id, self.student_user_id = self._add_student("HW_STUDENT_A", "Homework Student A")
        self.other_student_id, _other_user_id = self._add_student("HW_STUDENT_B", "Homework Student B")
        self.db.execute("UPDATE classes SET teacher_id=? WHERE id=?", (self.teacher_id, self.class_id))
        self.db.execute("DELETE FROM enrollments WHERE class_id=?", (self.class_id,))
        for student_id in (self.student_id, self.other_student_id):
            self.db.execute(
                "INSERT INTO enrollments(class_id,student_id,status) VALUES(?,?,'ENROLLED') "
                "ON CONFLICT(class_id,student_id) DO UPDATE SET status='ENROLLED'",
                (self.class_id, student_id),
            )
        self.db.execute(
            "INSERT INTO course_syllabus_sessions(course_id,session_number,title) VALUES(?,999,'Homework workflow') "
            "ON CONFLICT(course_id,session_number) DO UPDATE SET title=excluded.title",
            (self.course_id,),
        )
        self.db.execute(
            "INSERT INTO course_lecture_plans(course_id,session_number,title,homework) VALUES(?,999,'Homework workflow','Read lesson 1 and answer questions.')",
            (self.course_id,),
        )
        self.db.execute(
            "INSERT INTO timetable_sessions(class_id,session_number,session_date,start_time,end_time,room,teacher_id,status) "
            "VALUES(?,999,'2099-10-01','09:00','10:00','QA room',?,'SCHEDULED')",
            (self.class_id, self.teacher_id),
        )
        self.session_id = int(self.db.execute("SELECT last_insert_rowid()").fetchone()[0])
        self.db.execute(
            "INSERT INTO users(username,email,full_name,password_hash,role,permissions_json) VALUES(?,?,?,?,?,?)",
            ("test_homework_staff", "test_homework_staff@example.test", "Homework Staff", password_hash(TEST_PASSWORD), "STAFF", '["Quản lý đào tạo"]'),
        )
        self.staff_id = int(self.db.execute("SELECT last_insert_rowid()").fetchone()[0])
        self.db.commit()

        self.teacher = ApiClient(self.server)
        self.student = ApiClient(self.server)
        self.other_student = ApiClient(self.server)
        self.staff = ApiClient(self.server)
        self.assertEqual(self.teacher.request("POST", "/api/auth/login", {"login": "test_homework_teacher", "password": TEST_PASSWORD})[0], 200)
        self.assertEqual(self.student.request("POST", "/api/auth/login", {"login": "test_hw_student_a", "password": TEST_PASSWORD})[0], 200)
        self.assertEqual(self.other_student.request("POST", "/api/auth/login", {"login": "test_hw_student_b", "password": TEST_PASSWORD})[0], 200)
        self.assertEqual(self.staff.request("POST", "/api/auth/login", {"login": "test_homework_staff", "password": TEST_PASSWORD})[0], 200)

    def tearDown(self) -> None:
        self.server.shutdown()
        self.server.server_close()
        self.server.service.close()
        self.tmp.cleanup()

    def _add_user(self, username: str, role: str, full_name: str) -> int:
        self.db.execute(
            "INSERT INTO users(username,email,full_name,password_hash,role) VALUES(?,?,?,?,?)",
            (username, f"{username}@example.test", full_name, password_hash(TEST_PASSWORD), role),
        )
        return int(self.db.execute("SELECT last_insert_rowid()").fetchone()[0])

    def _add_student(self, code: str, full_name: str) -> tuple[int, int]:
        username = "test_" + code.lower()
        user_id = self._add_user(username, "STUDENT", full_name)
        self.db.execute(
            "INSERT INTO students(user_id,student_code,full_name,email) VALUES(?,?,?,?)",
            (user_id, code, full_name, f"{username}@example.test"),
        )
        return int(self.db.execute("SELECT last_insert_rowid()").fetchone()[0]), user_id

    def test_teacher_can_filter_score_comment_and_legacy_assignment_remains(self) -> None:
        session_query = urlencode({"class_id": self.class_id})
        status, sessions = self.teacher.request("GET", f"/api/homework/sessions?{session_query}")
        self.assertEqual(status, 200, sessions)
        session = next(row for row in sessions["data"] if row["id"] == self.session_id)
        self.assertEqual(session["homework_content"], "Read lesson 1 and answer questions.")

        query = urlencode({"session_id": self.session_id, "student_status": "ENROLLED", "submission_status": "MISSING"})
        status, roster = self.teacher.request("GET", f"/api/homework/submissions?{query}")
        self.assertEqual(status, 200, roster)
        self.assertEqual({row["student_id"] for row in roster["data"]}, {self.student_id, self.other_student_id})
        self.assertTrue(all(row["submitted_at"] is None for row in roster["data"]))
        status, forbidden = self.teacher.request("POST", "/api/homework/submit", {"session_id": self.session_id, "answer": "forged"})
        self.assertEqual(status, 403, forbidden)
        status, premature = self.teacher.request("POST", "/api/homework/score", {
            "session_id": self.session_id, "student_id": self.student_id, "score": 8.5,
        })
        self.assertEqual(status, 409, premature)
        status, submitted = self.student.request("POST", "/api/homework/submit", {
            "session_id": self.session_id, "answer": "Answer before scoring",
        })
        self.assertEqual(status, 200, submitted)

        status, scored = self.teacher.request("POST", "/api/homework/score", {
            "session_id": self.session_id, "student_id": self.student_id, "score": 8.5,
        })
        self.assertEqual(status, 200, scored)
        self.assertEqual(scored["data"]["score"], 8.5)
        status, comment = self.teacher.request("POST", "/api/homework/comments", {
            "session_id": self.session_id, "student_id": self.student_id, "body": "Good work.",
        })
        self.assertEqual(status, 201, comment)
        self.assertEqual(comment["data"]["body"], "Good work.")
        comments_query = urlencode({"session_id": self.session_id, "student_id": self.student_id})
        self.assertEqual(self.teacher.request("GET", f"/api/homework/comments?{comments_query}")[1]["data"][0]["body"], "Good work.")

        status, legacy_assignment = self.admin.request("POST", "/api/homework", {
            "class_id": self.class_id, "title": "Legacy assignment", "due_date": "2099-10-08", "status": "OPEN",
        })
        self.assertEqual(status, 201, legacy_assignment)
        self.assertIn("Legacy assignment", [row["title"] for row in self.admin.request("GET", "/api/homework")[1]["data"]])

    def test_student_submission_attachment_privacy_and_scope(self) -> None:
        query = urlencode({"class_id": self.class_id})
        status, sessions = self.student.request("GET", f"/api/homework/sessions?{query}")
        self.assertEqual(status, 200, sessions)
        self.assertIn(self.session_id, {row["id"] for row in sessions["data"]})
        rows_query = urlencode({"session_id": self.session_id, "submission_status": "ALL"})
        status, own_rows = self.student.request("GET", f"/api/homework/submissions?{rows_query}")
        self.assertEqual(status, 200, own_rows)
        self.assertEqual([row["student_id"] for row in own_rows["data"]], [self.student_id])

        pdf = base64.b64encode(b"%PDF-1.4\nQA attachment").decode("ascii")
        status, submitted = self.student.request("POST", "/api/homework/submit", {
            "session_id": self.session_id, "student_id": self.other_student_id,
            "answer": "My answer", "attachment_name": "answer.pdf", "attachment_base64": pdf,
        })
        self.assertEqual(status, 200, submitted)
        self.assertEqual(submitted["data"]["student_id"], self.student_id)
        self.assertEqual(submitted["data"]["answer"], "My answer")
        self.assertTrue(submitted["data"]["submitted_at"])
        self.assertEqual(submitted["data"]["attachment_name"], "answer.pdf")

        status, saved_rows = self.student.request("GET", f"/api/homework/submissions?{rows_query}")
        self.assertEqual(status, 200, saved_rows)
        self.assertEqual(len(saved_rows["data"]), 1)
        self.assertEqual(saved_rows["data"][0]["student_id"], self.student_id)
        self.assertTrue(saved_rows["data"][0]["submission_id"])
        file_id = saved_rows["data"][0]["submission_id"]
        status, attachment = self.student.request("GET", f"/api/homework/submissions/{file_id}/attachment")
        self.assertEqual(status, 200, attachment)
        self.assertEqual(base64.b64decode(attachment["data"]["file_base64"]), b"%PDF-1.4\nQA attachment")

        status, outsider = self.student.request("GET", f"/api/homework/comments?{urlencode({'session_id': self.session_id, 'student_id': self.other_student_id})}")
        self.assertEqual(status, 404, outsider)
        status, forbidden_score = self.student.request("POST", "/api/homework/score", {"session_id": self.session_id, "student_id": self.student_id, "score": 10})
        self.assertEqual(status, 403, forbidden_score)
        status, invalid_file = self.student.request("POST", "/api/homework/submit", {
            "session_id": self.session_id, "answer": "My answer", "attachment_name": "bad.exe", "attachment_base64": pdf,
        })
        self.assertEqual(status, 400, invalid_file)

    def test_staff_permission_gate_and_teacher_cannot_cross_session_scope(self) -> None:
        session_two = self.db.execute(
            "INSERT INTO timetable_sessions(class_id,session_number,session_date,start_time,end_time,room,teacher_id,status) "
            "VALUES(?,998,'2099-10-02','11:00','12:00','QA room',?,'SCHEDULED')",
            (self.class_id, self.other_teacher_id),
        )
        other_session_id = int(session_two.lastrowid)
        self.db.commit()
        status, allowed = self.staff.request("GET", f"/api/homework/sessions?class_id={self.class_id}")
        self.assertEqual(status, 200, allowed)
        status, denied = self.teacher.request("GET", f"/api/homework/submissions?session_id={other_session_id}")
        self.assertEqual(status, 403, denied)

        no_training = ApiClient(self.server)
        self.db.execute(
            "INSERT INTO users(username,email,full_name,password_hash,role) VALUES(?,?,?,?,?)",
            ("test_homework_sale", "test_homework_sale@example.test", "Homework Sale", password_hash(TEST_PASSWORD), "STAFF"),
        )
        self.db.commit()
        self.assertEqual(no_training.request("POST", "/api/auth/login", {"login": "test_homework_sale", "password": TEST_PASSWORD})[0], 200)
        status, denied_staff = no_training.request("GET", f"/api/homework/sessions?class_id={self.class_id}")
        self.assertEqual(status, 403, denied_staff)


if __name__ == "__main__":
    unittest.main()
