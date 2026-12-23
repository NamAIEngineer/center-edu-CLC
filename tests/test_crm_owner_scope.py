from __future__ import annotations

import tempfile
import threading
import unittest
from pathlib import Path

from app import create_server
from test_app import ApiClient, TEST_PASSWORD


class CrmOwnerScopeTests(unittest.TestCase):
    def setUp(self) -> None:
        self.tmp = tempfile.TemporaryDirectory()
        self.server = create_server(Path(self.tmp.name) / "crm-owner-scope.sqlite3", "127.0.0.1", 0)
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        self.thread.start()
        self.admin = ApiClient(self.server)
        status, payload = self.admin.request("POST", "/api/auth/login", {
            "login": "admin", "password": TEST_PASSWORD,
        })
        self.assertEqual(status, 200, payload)
        status, branch = self.admin.request("POST", "/api/branch-manager/branches", {
            "code": "CRM-OWNER-QA", "name": "CRM Owner QA",
        })
        self.assertEqual(status, 201, branch)
        self.branch_id = int(branch["data"]["id"])

    def tearDown(self) -> None:
        self.server.shutdown()
        self.server.server_close()
        self.server.service.close()
        self.tmp.cleanup()

    def _staff(self, username: str, full_name: str, groups: list[str]) -> tuple[ApiClient, int]:
        status, payload = self.admin.request("POST", "/api/staff", {
            "fullname": full_name, "username": username,
            "email": f"{username}@example.test", "password": "CrmOwnerQA123",
            "branch_id": self.branch_id, "roles": groups,
        })
        self.assertEqual(status, 201, payload)
        client = ApiClient(self.server)
        status, response = client.request("POST", "/api/auth/login", {
            "login": username, "password": "CrmOwnerQA123",
        })
        self.assertEqual(status, 200, response)
        return client, int(payload["data"]["id"])

    def _prospect(self, name: str, owner_id: int | None = None, owner_label: str | None = None) -> dict:
        body = {"full_name": name, "phone": "0900000000", "branch_id": self.branch_id}
        if owner_id is not None:
            body["sale_owner_user_id"] = owner_id
        if owner_label is not None:
            body["sale_owner"] = owner_label
        status, payload = self.admin.request("POST", "/api/potential-customers", body)
        self.assertEqual(status, 201, payload)
        return payload["data"]

    def _followup(self, client: ApiClient, lead_id: int) -> tuple[int, dict]:
        return client.request("POST", f"/api/potential-customers/{lead_id}/followups", {
            "action_type": "NOTE", "note": "Synthetic owner-scope QA",
        })

    def test_sale_owner_id_limits_writes_while_full_read_stays_available(self) -> None:
        sale_a, sale_a_id = self._staff("crm_owner_a", "Sale A", ["Nhân viên sale"])
        sale_b, sale_b_id = self._staff("crm_owner_b", "Sale B", ["Nhân viên sale"])
        sale_training, _ = self._staff("crm_owner_sale_training", "Sale Training", ["Nhân viên sale", "Quản lý đào tạo"])
        manager, _ = self._staff("crm_owner_manager", "CRM Manager", ["Quản lý khách hàng tiềm năng"])
        lead = self._prospect("Assigned prospect", sale_a_id)

        status, listing = sale_b.request("GET", "/api/potential-customers")
        self.assertEqual(status, 200, listing)
        visible = next(row for row in listing["data"] if row["id"] == lead["id"])
        self.assertEqual(visible["sale_owner_user_id"], sale_a_id)
        self.assertEqual(visible["phone"], "0900000000")
        self.assertEqual(sale_b.request("GET", f"/api/potential-customers/{lead['id']}")[0], 200)

        self.assertEqual(self._followup(sale_a, lead["id"])[0], 201)
        self.assertEqual(self._followup(sale_b, lead["id"])[0], 403)
        self.assertEqual(self._followup(sale_training, lead["id"])[0], 403)
        self.assertEqual(sale_training.request("POST", "/api/classes", {})[0], 400)
        self.assertEqual(sale_b.request("POST", f"/api/potential-customers/{lead['id']}", {
            "status": "QUALIFIED",
        })[0], 403)
        self.assertEqual(sale_b.request("POST", "/api/trial-registrations", {
            "potential_customer_id": lead["id"],
        })[0], 403)
        self.assertEqual(sale_b.request("POST", "/api/customer-tests", {
            "potential_customer_id": lead["id"],
        })[0], 403)
        self.assertEqual(sale_b.request("DELETE", f"/api/potential-customers/{lead['id']}", {
            "updated_at": lead["updated_at"],
        })[0], 403)
        self.assertEqual(self._followup(manager, lead["id"])[0], 403)
        self.assertEqual(manager.request("POST", f"/api/potential-customers/{lead['id']}", {
            "status": "QUALIFIED",
        })[0], 403)

        status, transfer = manager.request("POST", "/api/potential-customers/bulk-transfer", {
            "ids": [lead["id"]], "sale_owner_user_id": sale_b_id,
        })
        self.assertEqual(status, 200, transfer)
        detail_status, detail = sale_b.request("GET", f"/api/potential-customers/{lead['id']}")
        self.assertEqual(detail_status, 200, detail)
        self.assertEqual(detail["data"]["sale_owner_user_id"], sale_b_id)
        self.assertEqual(len(detail["data"]["followups"]), 1)
        self.assertEqual(self._followup(sale_a, lead["id"])[0], 403)
        self.assertEqual(self._followup(sale_b, lead["id"])[0], 201)

    def test_legacy_vietnamese_name_resolves_only_while_unique_then_transfer_uses_id(self) -> None:
        sale_a, sale_a_id = self._staff("crm_owner_vn_a", "Đặng Thị Ánh", ["Nhân viên sale"])
        sale_b, sale_b_id = self._staff("crm_owner_vn_b", "Sale Target", ["Nhân viên sale"])
        manager, _ = self._staff("crm_owner_vn_manager", "CRM Manager VN", ["Quản lý khách hàng tiềm năng"])
        lead = self._prospect("Legacy Vietnamese owner")
        self.server.service.db.execute(
            "UPDATE potential_customers SET sale_owner=? WHERE id=?", ("ĐẶNG THỊ ÁNH", lead["id"]),
        )
        self.server.service.db.commit()

        status, listing = sale_a.request("GET", "/api/potential-customers")
        self.assertEqual(status, 200, listing)
        self.assertEqual(next(row for row in listing["data"] if row["id"] == lead["id"])["sale_owner_user_id"], sale_a_id)
        self.assertEqual(self._followup(sale_a, lead["id"])[0], 201)

        duplicate, duplicate_id = self._staff("crm_owner_vn_duplicate", "Đặng Thị Ánh", ["Nhân viên sale"])
        self.assertNotEqual(sale_a_id, duplicate_id)
        self.assertEqual(self._followup(sale_a, lead["id"])[0], 403)
        self.assertEqual(self._followup(duplicate, lead["id"])[0], 403)
        status, ambiguous_create = self.admin.request("POST", "/api/potential-customers", {
            "full_name": "Ambiguous new assignment", "phone": "0900000003", "branch_id": self.branch_id,
            "sale_owner": "ĐẶNG THỊ ÁNH",
        })
        self.assertEqual(status, 400, ambiguous_create)

        status, transfer = manager.request("POST", "/api/potential-customers/bulk-transfer", {
            "ids": [lead["id"]], "sale_owner_user_id": sale_b_id,
        })
        self.assertEqual(status, 200, transfer)
        self.assertEqual(self._followup(sale_a, lead["id"])[0], 403)
        self.assertEqual(self._followup(duplicate, lead["id"])[0], 403)
        self.assertEqual(self._followup(sale_b, lead["id"])[0], 201)

    def test_sale_creation_defaults_to_self_and_cannot_assign_another_sale(self) -> None:
        sale_a, sale_a_id = self._staff("crm_owner_create_a", "Sale Create A", ["Nhân viên sale"])
        _, sale_b_id = self._staff("crm_owner_create_b", "Sale Create B", ["Nhân viên sale"])
        status, created = sale_a.request("POST", "/api/potential-customers", {
            "full_name": "Self assigned", "phone": "0900000001", "branch_id": self.branch_id,
        })
        self.assertEqual(status, 201, created)
        self.assertEqual(created["data"]["sale_owner_user_id"], sale_a_id)
        status, denied = sale_a.request("POST", "/api/potential-customers", {
            "full_name": "Wrong owner", "phone": "0900000002", "branch_id": self.branch_id,
            "sale_owner_user_id": sale_b_id,
        })
        self.assertEqual(status, 403, denied)

    def test_unassigned_prospect_remains_writable_and_owner_options_are_ids(self) -> None:
        sale, sale_id = self._staff("crm_owner_unassigned", "Sale Unassigned", ["Nhân viên sale"])
        lead = self._prospect("Unassigned prospect")
        self.assertEqual(self._followup(sale, lead["id"])[0], 201)
        status, options = sale.request("GET", "/api/crm/sale-owners")
        self.assertEqual(status, 200, options)
        self.assertIn(sale_id, {row["id"] for row in options["data"]})


if __name__ == "__main__":
    unittest.main()
