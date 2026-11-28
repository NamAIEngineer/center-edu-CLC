"""Course status must survive create, list, detail, update, and duplicate."""
import os
import tempfile
import threading
import unittest
from pathlib import Path
from unittest.mock import patch

from app import create_server
from test_app import ApiClient


class CourseStatusTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory(prefix="center-edu-course-status-")
        self.env = patch.dict(os.environ, {"CENTER_EDU_ADMIN_PASSWORD": "test-course-status"})
        self.env.start()
        self.server = create_server(Path(self.tmp.name) / "data.sqlite3", "127.0.0.1", 0, production=True)
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        self.thread.start()
        self.client = ApiClient(self.server)
        self.assertEqual(self.client.request("POST", "/api/auth/login", {"login": "admin", "password": "test-course-status"})[0], 200)

    def tearDown(self):
        self.server.shutdown()
        self.server.server_close()
        self.server.service.close()
        self.env.stop()
        self.tmp.cleanup()

    def test_inactive_course_remains_manageable(self):
        status, response = self.client.request("POST", "/api/courses", {
            "code": "TEST-COURSE-STATUS", "name": "Status test", "status": "Tạm khóa"
        })
        self.assertEqual(status, 201, response)
        course = response["data"]
        self.assertEqual(course["active"], 0)
        course_id = course["id"]
        status, response = self.client.request("GET", "/api/courses")
        self.assertEqual(status, 200)
        self.assertIn(course_id, [row["id"] for row in response["data"]])
        self.assertEqual(self.client.request("GET", f"/api/courses/{course_id}")[1]["data"]["active"], 0)
        status, response = self.client.request("POST", f"/api/courses/{course_id}", {"status": "Hoạt động"})
        self.assertEqual(status, 200, response)
        self.assertEqual(response["data"]["active"], 1)
        status, response = self.client.request("POST", f"/api/courses/{course_id}/duplicate", {})
        self.assertEqual(status, 201, response)
        self.assertEqual(response["data"]["active"], 1)

    def test_unknown_status_is_rejected(self):
        status, response = self.client.request("POST", "/api/courses", {
            "code": "TEST-BAD-STATUS", "name": "Bad status", "status": "unknown"
        })
        self.assertEqual(status, 400, response)
        self.assertEqual(response["error"]["code"], "VALIDATION_ERROR")
