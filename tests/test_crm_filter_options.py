"""CRM filter catalogs must reflect the active local training data."""
from __future__ import annotations

import tempfile
import threading
import unittest
from pathlib import Path
from urllib.parse import quote

from app import create_server
from test_app import ApiClient, TEST_PASSWORD


class CrmFilterOptionsTests(unittest.TestCase):
    def setUp(self) -> None:
        self.tmp = tempfile.TemporaryDirectory()
        self.server = create_server(Path(self.tmp.name) / "crm-filter-options.sqlite3", "127.0.0.1", 0)
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        self.thread.start()
        self.admin = self._login("admin", TEST_PASSWORD)
        status, branch = self.admin.request("POST", "/api/branch-manager/branches", {
            "code": "CRM-FILTER-QA", "name": "CRM Filter QA",
        })
        self.assertEqual(status, 201, branch)
        self.branch_id = branch["data"]["id"]

    def tearDown(self) -> None:
        self.server.shutdown()
        self.server.server_close()
        self.server.service.close()
        self.tmp.cleanup()

    def _login(self, username: str, password: str) -> ApiClient:
        client = ApiClient(self.server)
        status, payload = client.request("POST", "/api/auth/login", {
            "login": username, "password": password,
        })
        self.assertEqual(status, 200, payload)
        return client

    def _create_staff(self, username: str, groups: list[str]) -> ApiClient:
        status, payload = self.admin.request("POST", "/api/staff", {
            "fullname": username, "username": username,
            "email": f"{username}@example.test", "password": "FilterOptionsPassword123",
            "branch_id": self.branch_id, "roles": groups,
        })
        self.assertEqual(status, 201, payload)
        return self._login(username, "FilterOptionsPassword123")

    def test_filter_options_are_live_catalogs_and_do_not_contain_demo_placeholders(self) -> None:
        status, payload = self.admin.request("GET", "/api/crm/filter-options")
        self.assertEqual(status, 200, payload)
        data = payload["data"]
        self.assertEqual(set(data), {"classes", "courses", "sessions"})
        self.assertTrue(any(row["code"] == "ENG-FND-01" for row in data["classes"]))
        self.assertTrue(any(row["name"] == "English Foundation" for row in data["courses"]))
        self.assertTrue(any(row["label"] == "Thứ 3 18:30 - 20:00" for row in data["sessions"]))
        self.assertTrue(all(set(row) <= {"id", "code", "name", "course_id"} for row in data["classes"]))
        self.assertNotIn("Lớp Đàn Thầy Thái", str(data))
        self.assertNotIn("MissAlice", str(data))

    def test_sale_can_read_the_filter_catalog_but_unrelated_staff_cannot(self) -> None:
        sale = self._create_staff("crm_filter_sale", ["Nhân viên sale"])
        self.assertEqual(sale.request("GET", "/api/crm/filter-options")[0], 200)

        finance = self._create_staff("crm_filter_finance", ["Quản lý tài chính"])
        status, payload = finance.request("GET", "/api/crm/filter-options")
        self.assertEqual(status, 403, payload)
        self.assertEqual(payload["error"]["code"], "FORBIDDEN")

    def test_teacher_cannot_read_crm_filter_catalog(self) -> None:
        teacher = self._login("teacher", TEST_PASSWORD)
        status, payload = teacher.request("GET", "/api/crm/filter-options")
        self.assertEqual(status, 403, payload)
        self.assertEqual(payload["error"]["code"], "FORBIDDEN")

    def test_crm_and_sale_views_share_the_same_trial_and_pending_records(self) -> None:
        sale = self._create_staff("crm_filter_share_sale", ["Nhân viên sale"])
        data = {
            "customer_name": "QA shared pending record", "center_name": "QA Center",
            "session_name": "Thứ 2 09:00 - 10:30", "sessions_count": 4,
            "start_date": "2026-12-14", "course_name": "English Foundation",
            "note": "shared QA", "status": "Đang chờ", "created_by": "QA",
        }
        status, created = self.admin.request("POST", "/api/generated/screens", {
            "route": "/crm/pending_enrollment/index", "data": data,
        })
        self.assertEqual(status, 201, created)
        record_id = created["data"]["id"]
        status, sale_rows = sale.request("GET", "/api/generated/screens?route=/sale/pending_enrollment/index")
        self.assertEqual(status, 200, sale_rows)
        self.assertTrue(any(row["id"] == record_id for row in sale_rows["data"]["records"]))

        sale_data = {**data, "customer_name": "QA Sale-created trial", "status": "Đã vào lớp"}
        status, sale_created = sale.request("POST", "/api/generated/screens", {
            "route": "/sale/pending_enrollment/index", "data": sale_data,
        })
        self.assertEqual(status, 201, sale_created)
        sale_record = sale_created["data"]
        status, crm_rows = self.admin.request("GET", "/api/generated/screens?route=/crm/pending_enrollment/index")
        self.assertEqual(status, 200, crm_rows)
        self.assertTrue(any(row["id"] == sale_record["id"] for row in crm_rows["data"]["records"]))

        status, updated = sale.request("POST", f"/api/generated/screens/{sale_record['id']}", {
            "route": "/sale/pending_enrollment/index",
            "data": {"note": "edited from Sale"},
        })
        self.assertEqual(status, 200, updated)
        status, crm_rows = self.admin.request("GET", "/api/generated/screens?route=/crm/pending_enrollment/index")
        self.assertEqual(status, 200, crm_rows)
        shared = next(row for row in crm_rows["data"]["records"] if row["id"] == sale_record["id"])
        self.assertEqual(shared["data"]["note"], "edited from Sale")

        status, deleted = sale.request("DELETE", f"/api/generated/screens/{sale_record['id']}?route={quote('/sale/pending_enrollment/index')}&updated_at={quote(updated['data']['updated_at'])}")
        self.assertEqual(status, 200, deleted)
        status, crm_rows = self.admin.request("GET", "/api/generated/screens?route=/crm/pending_enrollment/index")
        self.assertEqual(status, 200, crm_rows)
        self.assertFalse(any(row["id"] == sale_record["id"] for row in crm_rows["data"]["records"]))


if __name__ == "__main__":
    unittest.main()
