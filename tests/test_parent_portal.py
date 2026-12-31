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
                "INSERT INTO parents(parent_code,full_name,phone,email,username,password_hash,student_ids_json,student_id,source_type,source_id,status) VALUES(?,?,?,?,?,?,?,?,?,?,?)",
                ("PORTAL-PARENT-1", "QA Parent", "0340000001", "parent@example.test", "qa-parent", password_hash("parent-portal-test-password"), json.dumps([child_id]), child_id, "Học viên", "QA-REFERRAL-001", "ACTIVE"),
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

    def test_parent_list_filters_accept_default_and_match_status_source_and_student_count(self) -> None:
        status, all_parents = self.admin.request("GET", "/api/parents?status=T%E1%BA%A5t+c%E1%BA%A3+tr%E1%BA%A1ng+th%C3%A1i")
        self.assertEqual(status, 200, all_parents)
        self.assertEqual([row["username"] for row in all_parents["data"]], ["qa-parent"])

        status, filtered = self.admin.request(
            "GET",
            "/api/parents?status=Ho%E1%BA%A1t+%C4%91%E1%BB%99ng&source_type=H%E1%BB%8Dc+vi%C3%AAn"
            "&source=QA-REFERRAL-001&student_count=Ph%E1%BB%A5+huynh+c%C3%B3+1+h%E1%BB%8Dc+vi%C3%AAn",
        )
        self.assertEqual(status, 200, filtered)
        self.assertEqual([row["username"] for row in filtered["data"]], ["qa-parent"])

        status, none = self.admin.request("GET", "/api/parents?student_count=Ph%E1%BB%A5+huynh+c%C3%B3+nhi%E1%BB%81u+h%E1%BB%8Dc+vi%C3%AAn")
        self.assertEqual(status, 200, none)
        self.assertEqual(none["data"], [])

        status, invalid = self.admin.request("GET", "/api/parents?status=not-a-status")
        self.assertEqual(status, 400, invalid)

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

    def test_parent_can_submit_and_track_absence_for_linked_enrollment_only(self) -> None:
        parent = self._parent_login()
        from_date = (date.today() + timedelta(days=2)).isoformat()
        to_date = (date.today() + timedelta(days=3)).isoformat()
        status, created = parent.request("POST", f"/api/parent/children/{self.student_id}/absence-requests", {
            "class_id": self.class_id, "from_date": from_date, "to_date": to_date,
            "reason": "QA parent absence request",
        })
        self.assertEqual(status, 201, created)
        request_id = created["data"]["id"]
        self.assertEqual(created["data"]["status"], "Chưa phê duyệt")
        self.assertEqual(created["data"]["reason"], "QA parent absence request")
        self.assertEqual(created["data"]["class_name"], "QA Parent Portal Class")
        self.assertEqual(created["data"]["from_date"], from_date)
        self.assertEqual(created["data"]["to_date"], to_date)

        status, dashboard = parent.request("GET", f"/api/parent/children/{self.student_id}/dashboard")
        self.assertEqual(status, 200, dashboard)
        self.assertEqual([row["id"] for row in dashboard["data"]["absence_requests"]], [request_id])

        status, staff_records = self.admin.request("GET", "/api/generated/screens?route=%2Ftraining%2Fabsent-v2")
        self.assertEqual(status, 200, staff_records)
        staff_row = next(row for row in staff_records["data"]["records"] if row["id"] == request_id)
        self.assertEqual(staff_row["data"]["student_id"], self.student_id)
        self.assertEqual(staff_row["data"]["status"], "Chưa phê duyệt")
        self.assertEqual(staff_row["display_data"]["status_updated_by_name"], "Phụ huynh")
        status, reviewed = self.admin.request("POST", f"/api/training/absence/{request_id}/status", {
            "status": "Đồng ý", "version": staff_row["version"],
        })
        self.assertEqual(status, 200, reviewed)
        status, dashboard = parent.request("GET", f"/api/parent/children/{self.student_id}/dashboard")
        self.assertEqual(status, 200, dashboard)
        self.assertEqual(dashboard["data"]["absence_requests"][0]["status"], "Đồng ý")

        count_before = self.server.service.db.execute(
            "SELECT COUNT(*) FROM generated_screen_records WHERE route='/training/absent-v2'"
        ).fetchone()[0]
        status, denied = parent.request("POST", f"/api/parent/children/{self.other_student_id}/absence-requests", {
            "class_id": self.class_id, "from_date": from_date, "to_date": to_date, "reason": "QA unauthorized child",
        })
        self.assertEqual(status, 404, denied)
        self.assertEqual(denied["error"]["code"], "STUDENT_NOT_FOUND")
        status, injected = parent.request("POST", f"/api/parent/children/{self.student_id}/absence-requests", {
            "class_id": self.class_id, "from_date": from_date, "to_date": to_date,
            "reason": "QA injected student", "student_id": self.other_student_id,
        })
        self.assertEqual(status, 400, injected)
        status, invalid_range = parent.request("POST", f"/api/parent/children/{self.student_id}/absence-requests", {
            "class_id": self.class_id, "from_date": to_date, "to_date": from_date,
            "reason": "QA invalid date range",
        })
        self.assertEqual(status, 400, invalid_range)
        count_after = self.server.service.db.execute(
            "SELECT COUNT(*) FROM generated_screen_records WHERE route='/training/absent-v2'"
        ).fetchone()[0]
        self.assertEqual(count_after, count_before, "denied or invalid parent requests must not create records")

    def test_phone_alias_login_is_supported_and_logout_clears_parent_session(self) -> None:
        parent = ApiClient(self.server)
        status, payload = parent.request("POST", "/api/auth/login", {"login": "0340000001", "password": "parent-portal-test-password"})
        self.assertEqual(status, 200, payload)
        self.assertEqual(payload["user"]["role"], "PARENT")
        self.assertEqual(parent.request("POST", "/api/auth/logout", {})[0], 200)
        status, response = parent.request("GET", "/api/auth/me")
        self.assertEqual(status, 200)
        self.assertFalse(response["authenticated"])

    def test_admin_password_reset_validates_and_revokes_parent_sessions(self) -> None:
        status, branch = self.admin.request("POST", "/api/branch-manager/branches", {
            "code": "PORTAL-PASSWORD-QA", "name": "Parent Password QA",
        })
        self.assertEqual(status, 201, branch)
        branch_id = branch["data"]["id"]
        status, student = self.admin.request("POST", "/api/students", {
            "student_code": "PORTAL-PASSWORD-CHILD", "full_name": "QA Password Reset Child",
            "email": "portal-password-child@example.test", "branch_id": branch_id,
        })
        self.assertEqual(status, 201, student)
        status, created = self.admin.request("POST", "/api/parents", {
            "code": "PORTAL-PASSWORD-PARENT", "fullname": "QA Password Reset Parent",
            "username": "portal_password_parent", "email": "portal-password-parent@example.test",
            "phone": "0340000098", "password": "Parent-Old-Password-123",
            "branch_id": branch_id, "student_ids": [student["data"]["id"]],
        })
        self.assertEqual(status, 201, created)
        parent_id = created["data"]["id"]

        existing_session = ApiClient(self.server)
        status, login = existing_session.request("POST", "/api/auth/login", {
            "login": "portal_password_parent", "password": "Parent-Old-Password-123",
        })
        self.assertEqual(status, 200, login)

        status, short_password = self.admin.request("POST", f"/api/parents/{parent_id}", {
            "version": created["data"]["version"], "password": "short",
        })
        self.assertEqual(status, 400, short_password)
        status, long_password = self.admin.request("POST", f"/api/parents/{parent_id}", {
            "version": created["data"]["version"], "password": "x" * 513,
        })
        self.assertEqual(status, 400, long_password)
        status, blank_password = self.admin.request("POST", f"/api/parents/{parent_id}", {
            "version": created["data"]["version"], "password": " " * 6,
        })
        self.assertEqual(status, 400, blank_password)
        self.assertEqual(existing_session.request("GET", "/api/parent/children")[0], 200)

        status, updated = self.admin.request("POST", f"/api/parents/{parent_id}", {
            "version": created["data"]["version"], "password": "Parent-New-Password-456",
        })
        self.assertEqual(status, 200, updated)
        self.assertNotIn("password_hash", updated["data"])
        self.assertEqual(existing_session.request("GET", "/api/parent/children")[0], 401)

        old_account = ApiClient(self.server)
        self.assertEqual(old_account.request("POST", "/api/auth/login", {
            "login": "portal_password_parent", "password": "Parent-Old-Password-123",
        })[0], 401)
        new_account = ApiClient(self.server)
        status, new_login = new_account.request("POST", "/api/auth/login", {
            "login": "portal_password_parent", "password": "Parent-New-Password-456",
        })
        self.assertEqual(status, 200, new_login)
        self.assertEqual(new_login["user"]["role"], "PARENT")
        self.assertEqual(new_account.request("GET", "/api/parent/children")[1]["data"][0]["id"], student["data"]["id"])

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
