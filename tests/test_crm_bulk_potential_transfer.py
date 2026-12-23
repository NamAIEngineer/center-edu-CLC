from __future__ import annotations

import tempfile
import threading
import unittest
from pathlib import Path

from app import create_server
from test_app import ApiClient, TEST_PASSWORD


class CrmBulkPotentialTransferTests(unittest.TestCase):
    def setUp(self) -> None:
        self.tmp = tempfile.TemporaryDirectory()
        self.server = create_server(Path(self.tmp.name) / "crm-transfer.sqlite3", "127.0.0.1", 0)
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        self.thread.start()
        self.admin = ApiClient(self.server)
        status, payload = self.admin.request("POST", "/api/auth/login", {
            "login": "admin", "password": TEST_PASSWORD,
        })
        self.assertEqual(status, 200, payload)
        self.source_branch = self._branch("CRM-TRANSFER-SOURCE", "CRM Transfer Source")
        self.target_branch = self._branch("CRM-TRANSFER-TARGET", "CRM Transfer Target")
        status, target = self.admin.request("POST", "/api/staff", {
            "fullname": "Sale Target", "username": "crm_transfer_target",
            "email": "crm_transfer_target@example.test", "password": "CrmTransferQA123",
            "branch_id": self.source_branch, "roles": ["Nhân viên sale"],
        })
        self.assertEqual(status, 201, target)
        self.target_owner_id = int(target["data"]["id"])

    def tearDown(self) -> None:
        self.server.shutdown()
        self.server.server_close()
        self.server.service.close()
        self.tmp.cleanup()

    def _branch(self, code: str, name: str) -> int:
        status, payload = self.admin.request("POST", "/api/branch-manager/branches", {
            "code": code, "name": name,
        })
        self.assertEqual(status, 201, payload)
        return int(payload["data"]["id"])

    def _prospect(self, name: str, owner: str = "") -> dict:
        status, payload = self.admin.request("POST", "/api/potential-customers", {
            "full_name": name,
            "phone": "0900000000",
            "sale_owner": owner,
            "branch_id": self.source_branch,
        })
        self.assertEqual(status, 201, payload)
        return payload["data"]

    def _staff(self, username: str, roles: list[str]) -> ApiClient:
        status, payload = self.admin.request("POST", "/api/staff", {
            "fullname": username,
            "username": username,
            "email": f"{username}@example.test",
            "password": "CrmTransferQA123",
            "branch_id": self.source_branch,
            "roles": roles,
        })
        self.assertEqual(status, 201, payload)
        client = ApiClient(self.server)
        status, payload = client.request("POST", "/api/auth/login", {
            "login": username, "password": "CrmTransferQA123",
        })
        self.assertEqual(status, 200, payload)
        return client

    def _care_history(self, prospect_id: int) -> dict:
        status, payload = self.admin.request("POST", f"/api/potential-customers/{prospect_id}/followups", {
            "action_type": "CALL", "note": "Synthetic QA follow-up", "outcome": "Reached",
        })
        self.assertEqual(status, 201, payload)
        return payload["data"]["followups"][0]

    def _transfer(self, client: ApiClient, ids: list[int], **overrides):
        body = {
            "ids": ids,
            "sale_owner_user_id": self.target_owner_id,
            "branch_id": self.target_branch,
            **overrides,
        }
        return client.request("POST", "/api/potential-customers/bulk-transfer", body)

    def _read(self, prospect_ids: list[int]) -> dict[int, dict]:
        status, payload = self.admin.request("GET", "/api/potential-customers")
        self.assertEqual(status, 200, payload)
        return {int(row["id"]): row for row in payload["data"] if int(row["id"]) in prospect_ids}

    def _detail(self, prospect_id: int) -> dict:
        status, payload = self.admin.request("GET", f"/api/potential-customers/{prospect_id}")
        self.assertEqual(status, 200, payload)
        return payload["data"]

    def test_admin_transfer_updates_branch_and_owner_and_keeps_care_history(self) -> None:
        records = [self._prospect("Admin transfer one"), self._prospect("Admin transfer two")]
        history = {row["id"]: self._care_history(row["id"])["id"] for row in records}

        status, payload = self._transfer(self.admin, [row["id"] for row in records])
        self.assertEqual(status, 200, payload)
        self.assertEqual(payload["data"]["count"], 2)
        self.assertTrue(payload["data"]["care_history_retained"])

        refreshed = self._read([row["id"] for row in records])
        self.assertEqual(set(refreshed), {row["id"] for row in records})
        for row in records:
            current = refreshed[row["id"]]
            self.assertEqual(current["sale_owner"], "Sale Target")
            self.assertEqual(current["branch_id"], self.target_branch)
            self.assertEqual([item["id"] for item in self._detail(row["id"])["followups"]], [history[row["id"]]])

    def test_crm_manager_can_transfer_but_sale_only_cannot_transfer_or_reassign(self) -> None:
        prospect = self._prospect("Staff transfer target")
        care_id = self._care_history(prospect["id"])["id"]
        manager = self._staff("crm_transfer_manager", ["Quản lý khách hàng tiềm năng"])
        sale = self._staff("crm_transfer_sale", ["Nhân viên sale"])

        status, payload = self._transfer(manager, [prospect["id"]])
        self.assertEqual(status, 200, payload)
        after_manager = self._read([prospect["id"]])[prospect["id"]]
        self.assertEqual(after_manager["sale_owner"], "Sale Target")
        self.assertEqual(after_manager["sale_owner_user_id"], self.target_owner_id)
        self.assertEqual(after_manager["branch_id"], self.target_branch)
        self.assertEqual(self._detail(prospect["id"])["followups"][0]["id"], care_id)

        before_sale_attempt = (after_manager["sale_owner"], after_manager["branch_id"])
        status, denied = self._transfer(sale, [prospect["id"]])
        self.assertEqual(status, 403, denied)
        self.assertEqual(sale.request("POST", f"/api/potential-customers/{prospect['id']}", {
            "sale_owner": "Unauthorized Individual Sale",
        })[0], 403)
        after_sale_attempt = self._read([prospect["id"]])[prospect["id"]]
        self.assertEqual((after_sale_attempt["sale_owner"], after_sale_attempt["branch_id"]), before_sale_attempt)

    def test_invalid_selection_rolls_back_every_assignment(self) -> None:
        records = [self._prospect("Atomic transfer one"), self._prospect("Atomic transfer two")]
        before = self._read([row["id"] for row in records])

        status, payload = self._transfer(self.admin, [records[0]["id"], 999999999])
        self.assertEqual(status, 404, payload)
        after = self._read([row["id"] for row in records])
        self.assertEqual(
            {key: (row["sale_owner"], row["branch_id"], row["version"]) for key, row in after.items()},
            {key: (row["sale_owner"], row["branch_id"], row["version"]) for key, row in before.items()},
        )

    def test_duplicate_and_invalid_ids_are_rejected_before_write(self) -> None:
        prospect = self._prospect("Invalid transfer target")
        for ids, expected_status in (([prospect["id"], prospect["id"]], 400), ([True], 400), ([1.5], 400)):
            with self.subTest(ids=ids):
                status, _ = self._transfer(self.admin, ids)
                self.assertEqual(status, expected_status)
        unchanged = self._read([prospect["id"]])[prospect["id"]]
        self.assertEqual(unchanged["sale_owner"], "")
        self.assertEqual(unchanged["branch_id"], self.source_branch)


if __name__ == "__main__":
    unittest.main()
