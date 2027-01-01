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

    def test_shared_sale_can_work_crm_but_cannot_delete_or_share_across_branches(self) -> None:
        primary, primary_id = self._staff("crm_share_primary", "Primary Sale", ["Nhân viên sale"])
        shared, shared_id = self._staff("crm_share_secondary", "Secondary Sale", ["Nhân viên sale"])
        manager, _ = self._staff("crm_share_manager", "CRM Share Manager", ["Quản lý khách hàng tiềm năng"])
        other_branch_status, other_branch = self.admin.request("POST", "/api/branch-manager/branches", {
            "code": "CRM-SHARE-OTHER", "name": "CRM Share Other Branch",
        })
        self.assertEqual(other_branch_status, 201, other_branch)
        other_branch_sale_status, other_branch_sale = self.admin.request("POST", "/api/staff", {
            "fullname": "Other Branch Sale", "username": "crm_share_other_branch",
            "email": "crm-share-other-branch@example.test", "password": "CrmOwnerQA123",
            "branch_id": int(other_branch["data"]["id"]), "roles": ["Nhân viên sale"],
        })
        self.assertEqual(other_branch_sale_status, 201, other_branch_sale)
        lead = self._prospect("Explicitly shared prospect", primary_id)

        denied_options_status, _ = shared.request("GET", f"/api/potential-customers/{lead['id']}/share-options")
        self.assertEqual(denied_options_status, 403)
        options_status, options = manager.request("GET", f"/api/potential-customers/{lead['id']}/share-options")
        self.assertEqual(options_status, 200, options)
        option_ids = {row["id"] for row in options["data"]["options"]}
        self.assertIn(shared_id, option_ids)
        self.assertNotIn(primary_id, option_ids)
        self.assertNotIn(int(other_branch_sale["data"]["id"]), option_ids)

        invalid_status, _ = manager.request("POST", f"/api/potential-customers/{lead['id']}/shares", {
            "sale_user_ids": [shared_id, int(other_branch_sale["data"]["id"])],
            "version": options["data"]["version"],
        })
        self.assertEqual(invalid_status, 400)
        self.assertEqual(self._followup(shared, lead["id"])[0], 403)

        share_status, shared_detail = manager.request("POST", f"/api/potential-customers/{lead['id']}/shares", {
            "sale_user_ids": [shared_id, shared_id], "version": options["data"]["version"],
        })
        self.assertEqual(share_status, 200, shared_detail)
        self.assertEqual(shared_detail["data"]["shared_sale_user_ids"], [shared_id])
        self.assertEqual(shared_detail["data"]["sale_assistant"], "Secondary Sale")
        filter_status, filtered = manager.request("GET", "/api/potential-customers?sale_assistant=Secondary%20Sale")
        self.assertEqual(filter_status, 200, filtered)
        self.assertIn(lead["id"], {row["id"] for row in filtered["data"]})
        self.assertEqual(self._followup(shared, lead["id"])[0], 201)
        trial_status, trial = shared.request("POST", "/api/trial-registrations", {
            "potential_customer_id": lead["id"], "full_name": lead["full_name"], "trial_date": "2027-01-05",
        })
        self.assertEqual(trial_status, 201, trial)
        test_status, test = shared.request("POST", "/api/customer-tests", {
            "potential_customer_id": lead["id"], "customer_name": lead["full_name"],
            "test_date": "2027-01-05", "score": 7.5,
        })
        self.assertEqual(test_status, 201, test)
        current_status, current = shared.request("GET", f"/api/potential-customers/{lead['id']}")
        self.assertEqual(current_status, 200, current)
        edit_status, edited = shared.request("POST", f"/api/potential-customers/{lead['id']}", {
            "status": "CONTACTED", "version": current["data"]["version"],
        })
        self.assertEqual(edit_status, 200, edited)
        self.assertEqual(edited["data"]["status"], "CONTACTED")
        self.assertEqual(shared.request("DELETE", f"/api/potential-customers/{lead['id']}", {})[0], 403)
        self.assertEqual(shared.request("POST", f"/api/potential-customers/{lead['id']}/shares", {
            "sale_user_ids": [], "version": edited["data"]["version"],
        })[0], 403)

        stale_status, _ = manager.request("POST", f"/api/potential-customers/{lead['id']}/shares", {
            "sale_user_ids": [], "version": options["data"]["version"],
        })
        self.assertEqual(stale_status, 409)
        clear_options_status, clear_options = manager.request("GET", f"/api/potential-customers/{lead['id']}/share-options")
        self.assertEqual(clear_options_status, 200, clear_options)

        self.server.service.db.execute(
            "UPDATE bm_entity_scopes SET branch_id=? WHERE entity='staff' AND entity_id=?",
            (int(other_branch["data"]["id"]), shared_id),
        )
        self.server.service.db.commit()
        moved_sale_status, _ = self._followup(shared, lead["id"])
        self.assertIn(moved_sale_status, {403, 404})
        stale_filter_status, stale_filtered = manager.request(
            "GET", "/api/potential-customers?sale_assistant=Secondary%20Sale",
        )
        self.assertEqual(stale_filter_status, 200, stale_filtered)
        self.assertNotIn(lead["id"], {row["id"] for row in stale_filtered["data"]})
        clear_status, cleared = manager.request("POST", f"/api/potential-customers/{lead['id']}/shares", {
            "sale_user_ids": [], "version": clear_options["data"]["version"],
        })
        self.assertEqual(clear_status, 200, cleared)
        self.assertEqual(cleared["data"]["shared_sale_user_ids"], [])
        self.assertEqual(self._followup(shared, lead["id"])[0], 403)


if __name__ == "__main__":
    unittest.main()
