from __future__ import annotations

import tempfile
import threading
import unittest
from pathlib import Path

from app import create_server
from modules.permissions import STAFF_PERMISSION_GROUPS
from test_app import ApiClient, TEST_PASSWORD


class StaffPermissionGroupTests(unittest.TestCase):
    def setUp(self) -> None:
        self.tmp = tempfile.TemporaryDirectory()
        self.server = create_server(Path(self.tmp.name) / "staff.sqlite3", "127.0.0.1", 0)
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        self.thread.start()
        self.admin = ApiClient(self.server)
        status, payload = self.admin.request("POST", "/api/auth/login", {
            "login": "admin", "password": TEST_PASSWORD,
        })
        self.assertEqual(status, 200, payload)
        status, payload = self.admin.request("POST", "/api/branch-manager/branches", {
            "code": "STAFF-GROUP-BRANCH", "name": "Staff Group Branch",
        })
        self.assertEqual(status, 201, payload)
        self.branch_id = payload["data"]["id"]

    def tearDown(self) -> None:
        self.server.shutdown()
        self.server.server_close()
        self.server.service.close()
        self.tmp.cleanup()

    def test_groups_are_validated_at_creation_and_cannot_change_on_edit(self) -> None:
        self.assertEqual(len(STAFF_PERMISSION_GROUPS), 7)
        body = {
            "fullname": "Group QA", "username": "group_qa", "email": "group-qa@example.test",
            "password": "GroupQAPassword123", "branch_id": self.branch_id,
            "roles": ["Quản lý trung tâm", "Nhân viên sale"],
        }
        status, payload = self.admin.request("POST", "/api/staff", body)
        self.assertEqual(status, 201, payload)
        row = payload["data"]
        self.assertEqual(row["roles"], body["roles"])
        self.assertEqual(self.server.service.db.execute(
            "SELECT role FROM users WHERE id=?", (row["id"],),
        ).fetchone()["role"], "STAFF")

        status, payload = self.admin.request("POST", f"/api/staff/{row['id']}", {
            "version": row["version"], "roles": ["Quản lý tài chính"],
        })
        self.assertEqual(status, 400, payload)
        self.assertEqual(payload["error"]["code"], "PERMISSIONS_IMMUTABLE")
        status, payload = self.admin.request("GET", f"/api/staff/{row['id']}")
        self.assertEqual(status, 200, payload)
        self.assertEqual(payload["data"]["roles"], body["roles"])

        status, payload = self.admin.request("POST", "/api/staff", {
            **body, "username": "group_qa_invalid", "email": "group-qa-invalid@example.test",
            "roles": ["Nhân viên chăm sóc khách hàng"],
        })
        self.assertEqual(status, 400, payload)
        self.assertEqual(payload["error"]["code"], "VALIDATION_ERROR")


if __name__ == "__main__":
    unittest.main()
