"""Course feedback: single-name create and persisted syllabus, on a disposable DB."""
import base64
import os
import tempfile
import threading
import unittest
from pathlib import Path
from unittest.mock import patch

from app import create_server
from test_app import ApiClient


class CourseSyllabusFeedbackTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory(prefix="center-edu-syllabus-")
        self.db_path = Path(self.tmp.name) / "production.sqlite3"
        self.env = patch.dict(os.environ, {"CENTER_EDU_ADMIN_PASSWORD": "test-syllabus-admin"})
        self.env.start()
        self.server = create_server(self.db_path, "127.0.0.1", 0, production=True)
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        self.thread.start()
        self.admin = ApiClient(self.server)
        self.assertEqual(self.admin.request("POST", "/api/auth/login", {
            "login": "admin", "password": "test-syllabus-admin",
        })[0], 200)

    def tearDown(self):
        self.server.shutdown()
        self.server.server_close()
        self.server.service.close()
        self.env.stop()
        self.tmp.cleanup()

    def request(self, method, path, body=None, expected=200, client=None):
        status, result = (client or self.admin).request(method, path, body)
        self.assertEqual(status, expected, result)
        return result.get("data", result.get("error"))

    def test_course_name_only_syllabus_document_and_reload(self):
        course = self.request("POST", "/api/courses", {
            "name": "Starter A", "sessions_count": 3, "unit": "Buổi",
        }, 201)
        self.assertEqual(course["code"], "STARTER A")
        self.assertEqual(course["unit"], "Buổi")
        course_id = course["id"]
        url = f"/api/courses/{course_id}/syllabus"
        self.assertEqual(self.request("GET", url)["sessions"], [])
        self.request("POST", f"{url}/sessions", {"session_number": 2, "title": "Phát âm", "content": "Dòng 1\nDòng 2"})
        self.request("POST", f"{url}/sessions", {"session_number": 1, "title": "Làm quen", "content": "Chào hỏi"})
        self.request("POST", f"{url}/sessions", {"session_number": 2, "title": "Phát âm mới", "content": "Nguyên âm"})
        self.assertEqual([row["session_number"] for row in self.request("GET", url)["sessions"]], [1, 2])
        self.assertEqual(self.request("GET", url)["sessions"][1]["title"], "Phát âm mới")
        pdf = b"%PDF-1.4\nsyllabus test"
        document = self.request("POST", f"{url}/document", {
            "filename": "starter.pdf", "content_base64": base64.b64encode(pdf).decode(),
        })
        self.assertEqual(document["filename"], "starter.pdf")
        self.assertEqual(base64.b64decode(self.request("GET", f"{url}/document")["content_base64"]), pdf)
        self.assertEqual(self.request("POST", f"/api/courses/{course_id}", {"sessions_count": 1}, 400)["code"], "VALIDATION_ERROR")
        old = self.request("POST", "/api/courses", {
            "code": "OLD-CODE", "name": "Tên cũ", "daily_evaluation": "Đánh giá cũ", "unit": "Lesson",
        }, 201)
        edited = self.request("POST", f"/api/courses/{old['id']}", {"name": "Tên mới", "unit": "Lesson"})
        self.assertEqual((edited["code"], edited["daily_evaluation"]), ("OLD-CODE", "Đánh giá cũ"))
        copy = self.request("POST", f"/api/courses/{course_id}/duplicate", {}, 201)
        self.assertEqual(len(self.request("GET", f"/api/courses/{copy['id']}/syllabus")["sessions"]), 2)
        self.assertEqual(base64.b64decode(self.request("GET", f"/api/courses/{copy['id']}/syllabus/document")["content_base64"]), pdf)
        self.server.shutdown(); self.server.server_close(); self.server.service.close()
        self.server = create_server(self.db_path, "127.0.0.1", 0, production=True)
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True); self.thread.start()
        self.admin = ApiClient(self.server)
        self.assertEqual(self.admin.request("POST", "/api/auth/login", {"login": "admin", "password": "test-syllabus-admin"})[0], 200)
        self.assertEqual(self.request("GET", url)["sessions"][1]["content"], "Nguyên âm")
        self.assertEqual(base64.b64decode(self.request("GET", f"{url}/document")["content_base64"]), pdf)
        self.request("DELETE", f"{url}/sessions/2")
        self.request("DELETE", f"{url}/document")
        self.assertEqual(len(self.request("GET", url)["sessions"]), 1)
        self.assertIsNone(self.request("GET", url)["document"])

    def test_invalid_input_and_teacher_cannot_change_syllabus(self):
        course = self.request("POST", "/api/courses", {"name": "Validation", "sessions_count": 2}, 201)
        url = f"/api/courses/{course['id']}/syllabus"
        for body in ({"session_number": 0, "title": "Bad"}, {"session_number": 3, "title": "Bad"},
                     {"session_number": 1, "title": ""}, {"title": "Missing number"},
                     {"session_number": 1, "title": "Bad", "content": "x" * 4001}):
            self.assertEqual(self.request("POST", f"{url}/sessions", body, 400)["code"], "VALIDATION_ERROR")
        for body, status in (({"filename": "bad.html", "content_base64": "YWJj"}, 400),
                             ({"filename": "fake.pdf", "content_base64": "YWJj"}, 400),
                             ({"filename": "a.pdf", "content_base64": "!"}, 400),
                             ({"filename": "a.pdf", "content_base64": base64.b64encode(b"%PDF-" + b"x" * 5000000).decode()}, 413)):
            self.request("POST", f"{url}/document", body, status)
        self.assertEqual(self.request("GET", url)["sessions"], [])
        self.assertIsNone(self.request("GET", url)["document"])
        branch = self.request("POST", "/api/branch-manager/branches", {"code": "SYLLABUS-B", "name": "Syllabus"}, 201)
        self.request("POST", "/api/teachers", {"full_name": "Syllabus Teacher", "username": "syllabus_teacher",
            "email": "syllabus@example.test", "password": "teacher-pass", "branch_id": branch["id"]}, 201)
        teacher = ApiClient(self.server)
        self.assertEqual(teacher.request("POST", "/api/auth/login", {"login": "syllabus_teacher", "password": "teacher-pass"})[0], 200)
        self.assertEqual(self.request("POST", f"{url}/sessions", {"session_number": 1, "title": "Denied"}, 403, teacher)["code"], "FORBIDDEN")
        self.assertEqual(self.request("POST", f"{url}/document", {"filename": "a.pdf", "content_base64": base64.b64encode(b"%PDF-1").decode()}, 403, teacher)["code"], "FORBIDDEN")
