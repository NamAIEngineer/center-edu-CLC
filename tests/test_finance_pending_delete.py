from __future__ import annotations

import tempfile
import threading
import unittest
from pathlib import Path
from urllib.parse import quote

from app import create_server
from test_app import ApiClient, TEST_PASSWORD


class FinancePendingDeleteTests(unittest.TestCase):
    def setUp(self) -> None:
        self.tmp = tempfile.TemporaryDirectory()
        self.server = create_server(Path(self.tmp.name) / "center.sqlite3", "127.0.0.1", 0)
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        self.thread.start()
        self.client = ApiClient(self.server)
        status, payload = self.client.request("POST", "/api/auth/login", {
            "login": "admin", "password": TEST_PASSWORD,
        })
        self.assertEqual(status, 200, payload)

    def tearDown(self) -> None:
        self.server.shutdown()
        self.server.server_close()
        self.server.service.close()
        self.tmp.cleanup()

    def _delete_url(self, resource: str, row: dict, token: str | None = None) -> str:
        path = f"/api/{resource}/{row['id']}"
        return path if token is None else path + "?updated_at=" + quote(token, safe="")

    def test_spend_and_reserve_delete_require_fresh_row_and_leave_audit(self) -> None:
        cases = (
            ("finance/spends", {
                "code": "PC-DELETE-TEST", "spend_date": "2026-11-30", "center_id": "test",
                "center_name": "Test Center", "content": "QA expense", "category": "Vận hành",
                "amount_vnd": 1000, "payment_method": "cash",
            }, "finance_spend", "code"),
            ("finance/reserves", {
                "reserve_code": "BL-DELETE-TEST", "student_name": "QA Student",
                "reserve_date": "2026-11-30", "amount_or_days": 1,
            }, "finance_reserve", "reserve_code"),
        )
        for resource, body, entity, key in cases:
            with self.subTest(resource=resource):
                status, payload = self.client.request("POST", f"/api/{resource}", body)
                self.assertEqual(status, 201, payload)
                row = payload["data"]
                status, payload = self.client.request("DELETE", self._delete_url(resource, row))
                self.assertEqual(status, 428, payload)
                change = {"content": "QA expense revised"} if resource.endswith("spends") else {"note": "QA reserve revised"}
                status, payload = self.client.request("POST", f"/api/{resource}/{row['id']}", change)
                self.assertEqual(status, 200, payload)
                updated = payload["data"]
                self.assertNotEqual(updated["updated_at"], row["updated_at"])
                status, payload = self.client.request("DELETE", self._delete_url(resource, row, row["updated_at"]))
                self.assertEqual(status, 409, payload)
                status, payload = self.client.request("GET", f"/api/{resource}/{row['id']}")
                self.assertEqual(status, 200, payload)
                status, payload = self.client.request("DELETE", self._delete_url(resource, row, updated["updated_at"]))
                self.assertEqual(status, 200, payload)
                self.assertEqual(payload["data"], {"id": row["id"], "deleted": True})
                status, payload = self.client.request("GET", f"/api/{resource}/{row['id']}")
                self.assertEqual(status, 404, payload)
                status, payload = self.client.request("GET", f"/api/{resource}?q={quote(row[key], safe='')}")
                self.assertEqual(status, 200, payload)
                self.assertEqual(payload["data"]["total"], 0)
                audit = self.server.service.db.execute(
                    "SELECT action,metadata_json FROM audit_events WHERE entity=? AND entity_id=? ORDER BY id DESC LIMIT 1",
                    (entity, str(row["id"])),
                ).fetchone()
                self.assertEqual(audit["action"], "DELETE")
                self.assertIn(row[key], audit["metadata_json"])

    def test_pending_cancel_is_distinct_from_delete(self) -> None:
        status, payload = self.client.request("POST", "/api/pending-enrollments", {
            "customer_name": "QA Pending", "phone": "0900000000",
        })
        self.assertEqual(status, 201, payload)
        row = payload["data"]
        status, payload = self.client.request("POST", f"/api/pending-enrollments/{row['id']}/cancel")
        self.assertEqual(status, 200, payload)
        status, payload = self.client.request("GET", f"/api/pending-enrollments/{row['id']}")
        self.assertEqual(status, 200, payload)
        cancelled = payload["data"]
        self.assertEqual(cancelled["status"], "CANCELLED")
        status, payload = self.client.request("DELETE", self._delete_url("pending-enrollments", row, row["updated_at"]))
        self.assertEqual(status, 409, payload)
        status, payload = self.client.request("DELETE", self._delete_url("pending-enrollments", row, cancelled["updated_at"]))
        self.assertEqual(status, 200, payload)
        status, payload = self.client.request("GET", f"/api/pending-enrollments/{row['id']}")
        self.assertEqual(status, 404, payload)
        audit = self.server.service.db.execute(
            "SELECT action FROM audit_events WHERE entity='pending_enrollment' AND entity_id=? ORDER BY id DESC LIMIT 1",
            (str(row["id"]),),
        ).fetchone()
        self.assertEqual(audit["action"], "DELETE")

    def test_teacher_cannot_delete_finance_or_pending_rows(self) -> None:
        status, branch = self.client.request("POST", "/api/branch-manager/branches", {
            "code": "DELETE-ROLE", "name": "Delete Role Center",
        })
        self.assertEqual(status, 201, branch)
        status, teacher = self.client.request("POST", "/api/teachers", {
            "full_name": "Delete Role Teacher", "username": "delete_role_teacher",
            "email": "delete-role@example.test", "password": "DeleteRolePassword123",
            "branch_id": branch["data"]["id"],
        })
        self.assertEqual(status, 201, teacher)
        teacher_client = ApiClient(self.server)
        status, payload = teacher_client.request("POST", "/api/auth/login", {
            "login": "delete_role_teacher", "password": "DeleteRolePassword123",
        })
        self.assertEqual(status, 200, payload)
        for resource in ("finance/spends", "finance/reserves", "pending-enrollments"):
            with self.subTest(resource=resource):
                status, payload = teacher_client.request("DELETE", f"/api/{resource}/1?updated_at=x")
                self.assertEqual(status, 403, payload)


if __name__ == "__main__":
    unittest.main()
