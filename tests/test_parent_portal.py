from __future__ import annotations

import json
import tempfile
import threading
import unittest
from datetime import date, timedelta
from pathlib import Path

from app import create_server, password_hash
from test_app import ApiClient, TEST_PASSWORD


class ParentPortalApiTests(unittest.TestCase):
    def setUp(self) -> None:
        self.tmp = tempfile.TemporaryDirectory()
        self.server = create_server(Path(self.tmp.name) / "parent-portal.sqlite3", "127.0.0.1", 0)
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        self.thread.start()
        self.admin = ApiClient(self.server)
        self.assertEqual(self.admin.request("POST", "/api/auth/login", {"login": "admin", "password": TEST_PASSWORD})[0], 200)
        self.student_id, self.other_student_id, self.class_id = self._seed_parent_data()

    def tearDown(self) -> None:
        self.server.shutdown()
        self.server.server_close()
        self.server.service.close()
        self.tmp.cleanup()

    def _seed_parent_data(self) -> tuple[int, int, int]:
        service = self.server.service
        admin_id = int(service.user_by_login("admin")["id"])
        today = date.today()
        with service.db_lock:
            cursor = service.db.execute(
                "INSERT INTO students(student_code,full_name,email) VALUES(?,?,?)",
                ("PORTAL-CHILD-1", "QA Child Linked", "linked@example.test"),
            )
            child_id = int(cursor.lastrowid)
            cursor = service.db.execute(
                "INSERT INTO students(student_code,full_name,email) VALUES(?,?,?)",
                ("PORTAL-CHILD-2", "QA Child Private", "private@example.test"),
            )
            other_id = int(cursor.lastrowid)
            cursor = service.db.execute(
                "INSERT INTO courses(code,name,level) VALUES(?,?,?)",
                ("PORTAL-COURSE", "QA Parent Portal Course", "A1"),
            )
            course_id = int(cursor.lastrowid)
            cursor = service.db.execute(
                "INSERT INTO classes(course_id,code,name,status,start_date) VALUES(?,?,?,?,?)",
                (course_id, "PORTAL-CLASS", "QA Parent Portal Class", "IN_PROGRESS", today.isoformat()),
            )
            class_id = int(cursor.lastrowid)
            service.db.execute("INSERT INTO enrollments(class_id,student_id,status) VALUES(?,?,'ENROLLED')", (class_id, child_id))
            session_cursor = service.db.execute(
                "INSERT INTO timetable_sessions(class_id,session_number,session_date,start_time,end_time,room) VALUES(?,?,?,?,?,?)",
                (class_id, 1, (today + timedelta(days=2)).isoformat(), "18:00", "19:30", "QA Room"),
            )
            session_id = int(session_cursor.lastrowid)
            service.db.execute(
                "INSERT INTO attendance(class_id,student_id,session_date,status,marked_by) VALUES(?,?,?,?,?)",
                (class_id, child_id, (today - timedelta(days=1)).isoformat(), "PRESENT", admin_id),
            )
            service.db.execute(
                "INSERT INTO evaluations(class_id,student_id,session_date,status,score,note,marked_by) VALUES(?,?,?,'PUBLISHED',?,?,?)",
                (class_id, child_id, (today - timedelta(days=1)).isoformat(), 8.5, "Good work", admin_id),
            )
            cursor = service.db.execute(
                "INSERT INTO tests(class_id,name,test_date,max_score,status) VALUES(?,?,?,?,?)",
                (class_id, "Published test", today.isoformat(), 10, "CLOSED"),
            )
            published_test_id = int(cursor.lastrowid)
            service.db.execute(
                "INSERT INTO test_results(test_id,student_id,score,note,marked_by) VALUES(?,?,?,?,?)",
                (published_test_id, child_id, 9, "Strong", admin_id),
            )
            cursor = service.db.execute(
                "INSERT INTO tests(class_id,name,test_date,max_score,status) VALUES(?,?,?,?,?)",
                (class_id, "Draft staff test", today.isoformat(), 10, "DRAFT"),
            )
            service.db.execute(
                "INSERT INTO test_results(test_id,student_id,score,marked_by) VALUES(?,?,?,?)",
                (int(cursor.lastrowid), child_id, 10, admin_id),
            )
            cursor = service.db.execute(
                "INSERT INTO homework(class_id,title,description,due_date,status,created_by) VALUES(?,?,?,?,?,?)",
                (class_id, "Published homework", "Read unit 1", (today + timedelta(days=4)).isoformat(), "OPEN", admin_id),
            )
            service.db.execute(
                "INSERT INTO homework_submissions(session_id,student_id,answer,submitted_at,score,attachment_name) VALUES(?,?,?,?,?,?)",
                (session_id, child_id, "QA private answer body", today.isoformat(), 8, "answer.pdf"),
            )
            service.db.execute(
                "INSERT INTO parents(parent_code,full_name,phone,email,username,password_hash,student_ids_json,student_id,status) VALUES(?,?,?,?,?,?,?,?,?)",
                ("PORTAL-PARENT-1", "QA Parent", "0340000001", "parent@example.test", "qa-parent", password_hash("parent-portal-test-password"), json.dumps([child_id]), child_id, "ACTIVE"),
            )
            service.db.execute(
                "INSERT INTO class_post_events(class_id,author_id,content,status,posted_at) VALUES(?,?,?,'PUBLISHED',?)",
                (class_id, admin_id, "Welcome to the new term", (today - timedelta(days=1)).isoformat()),
            )
            service.db.execute(
                "INSERT INTO class_post_events(class_id,author_id,content,status,posted_at) VALUES(?,?,?,'DRAFT',?)",
                (class_id, admin_id, "Hidden draft announcement", today.isoformat()),
            )
            service.db.commit()
        return child_id, other_id, class_id

    def _parent_login(self) -> ApiClient:
        client = ApiClient(self.server)
        status, payload = client.request("POST", "/api/auth/login", {"login": "qa-parent", "password": "parent-portal-test-password"})
        self.assertEqual(status, 200, payload)
        self.assertEqual(payload["user"]["role"], "PARENT")
        return client

    def test_parent_login_persists_and_only_reads_linked_child(self) -> None:
        parent = self._parent_login()
        status, me = parent.request("GET", "/api/auth/me")
        self.assertEqual(status, 200)
        self.assertTrue(me["authenticated"])
        self.assertEqual(me["user"]["role"], "PARENT")

        status, children = parent.request("GET", "/api/parent/children")
        self.assertEqual(status, 200)
        self.assertEqual([item["id"] for item in children["data"]], [self.student_id])
        self.assertNotIn("QA Child Private", json.dumps(children))

        status, dashboard = parent.request("GET", f"/api/parent/children/{self.student_id}/dashboard")
        self.assertEqual(status, 200)
        data = dashboard["data"]
        self.assertEqual(data["student"]["full_name"], "QA Child Linked")
        self.assertEqual(len(data["sessions"]), 1)
        self.assertEqual(len(data["attendance"]), 1)
        self.assertEqual(len(data["evaluations"]), 1)
        self.assertEqual([item["name"] for item in data["tests"]], ["Published test"])
        self.assertEqual([item["title"] for item in data["homework"]], ["Published homework"])
        self.assertEqual(len(data["submissions"]), 1)
        self.assertEqual(data["submissions"][0]["score"], 8)
        self.assertNotIn("answer", data["submissions"][0])
        self.assertNotIn("attachment_name", data["submissions"][0])
        self.assertEqual([item["content"] for item in data["class_posts"]], ["Welcome to the new term"])

        status, denied = parent.request("GET", f"/api/parent/children/{self.other_student_id}/dashboard")
        self.assertEqual(status, 404)
        self.assertEqual(denied["error"]["code"], "STUDENT_NOT_FOUND")
        for path in ("/api/students", "/api/finance/bills", "/api/_modules"):
            status, _ = parent.request("GET", path)
            self.assertEqual(status, 403, path)
        status, _ = parent.request("POST", "/api/students", {"full_name": "Should not exist"})
        self.assertEqual(status, 403)
        self.assertEqual(parent.request("GET", "/api/parent/children")[0], 200)

    def test_phone_alias_login_is_supported_and_logout_clears_parent_session(self) -> None:
        parent = ApiClient(self.server)
        status, payload = parent.request("POST", "/api/auth/login", {"login": "0340000001", "password": "parent-portal-test-password"})
        self.assertEqual(status, 200, payload)
        self.assertEqual(payload["user"]["role"], "PARENT")
        self.assertEqual(parent.request("POST", "/api/auth/logout", {})[0], 200)
        status, response = parent.request("GET", "/api/auth/me")
        self.assertEqual(status, 200)
        self.assertFalse(response["authenticated"])

    def test_ambiguous_parent_username_fails_closed(self) -> None:
        service = self.server.service
        with service.db_lock:
            service.db.execute(
                "INSERT INTO parents(parent_code,full_name,phone,email,username,password_hash,student_ids_json,student_id,status) VALUES(?,?,?,?,?,?,?,?,?)",
                ("PORTAL-PARENT-DUPLICATE", "Duplicate QA Parent", "0340000002", "duplicate@example.test", "qa-parent", password_hash("another-test-password"), json.dumps([self.student_id]), self.student_id, "ACTIVE"),
            )
            service.db.commit()
        parent = ApiClient(self.server)
        status, payload = parent.request("POST", "/api/auth/login", {"login": "qa-parent", "password": "parent-portal-test-password"})
        self.assertEqual(status, 401)
        self.assertEqual(payload["error"]["code"], "INVALID_CREDENTIALS")

    def test_inactive_parent_session_is_revoked_on_next_request(self) -> None:
        parent = self._parent_login()
        service = self.server.service
        with service.db_lock:
            service.db.execute("UPDATE parents SET status='INACTIVE' WHERE username='qa-parent'")
            service.db.commit()
        status, response = parent.request("GET", "/api/auth/me")
        self.assertEqual(status, 200)
        self.assertFalse(response["authenticated"])
        status, response = parent.request("GET", "/api/parent/children")
        self.assertEqual(status, 401)
        self.assertEqual(response["error"]["code"], "AUTH_REQUIRED")


if __name__ == "__main__":
    unittest.main()
