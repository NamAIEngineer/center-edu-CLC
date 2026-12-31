from __future__ import annotations

import sqlite3
import tempfile
import threading
import unittest
from pathlib import Path
from urllib.parse import quote

from app import create_server
from modules.crm_routes import CRMRoutesStore, RouteRecordScope
from test_app import ApiClient, TEST_PASSWORD


class CrmReturnToRawTests(unittest.TestCase):
    def setUp(self) -> None:
        self.tmp = tempfile.TemporaryDirectory()
        self.server = create_server(Path(self.tmp.name) / "crm-return.sqlite3", "127.0.0.1", 0)
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        self.thread.start()
        self.admin = self._login("admin", TEST_PASSWORD)
        status, branch = self.admin.request("POST", "/api/branch-manager/branches", {
            "code": "CRM-RETURN-QA", "name": "CRM Return QA",
        })
        self.assertEqual(status, 201, branch)
        self.branch_id = int(branch["data"]["id"])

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

    def _staff(self, username: str, groups: list[str]) -> tuple[ApiClient, int]:
        password = "CrmReturnQA123"
        status, payload = self.admin.request("POST", "/api/staff", {
            "fullname": username,
            "username": username,
            "email": f"{username}@example.test",
            "password": password,
            "branch_id": self.branch_id,
            "roles": groups,
        })
        self.assertEqual(status, 201, payload)
        return self._login(username, password), int(payload["data"]["id"])

    def _prospect(
        self,
        name: str,
        owner_id: int | None = None,
        *,
        branch_id: int | None = None,
        client: ApiClient | None = None,
    ) -> dict:
        payload = {
            "full_name": name,
            "phone": "0900123456",
            "email": "return-qa@example.test",
            "source": "Form đăng ký",
            "source_type": "Website",
            "date_of_birth": "2012-04-03",
            "parent_name": "Phụ huynh QA",
            "parent_phone": "0900654321",
            "parent_email": "parent-return-qa@example.test",
            "note": "Ghi chú gốc cần giữ",
            "branch_id": self.branch_id if branch_id is None else branch_id,
        }
        if owner_id is not None:
            payload["sale_owner_user_id"] = owner_id
        status, created = (client or self.admin).request("POST", "/api/potential-customers", payload)
        self.assertEqual(status, 201, created)
        return created["data"]

    def _create_tenant_branch(self, name: str) -> tuple[int, int]:
        db = self.server.service.db
        tenant = db.execute("INSERT INTO bm_tenants(name) VALUES(?)", (name,))
        tenant_id = int(tenant.lastrowid)
        branch = db.execute(
            "INSERT INTO bm_branches(tenant_id,code,name) VALUES(?,?,?)",
            (tenant_id, "MAIN", f"{name} branch"),
        )
        db.commit()
        return tenant_id, int(branch.lastrowid)

    def _set_admin_tenant(self, tenant_id: int) -> None:
        db = self.server.service.db
        user = db.execute("SELECT id FROM users WHERE username='admin'").fetchone()
        self.assertIsNotNone(user)
        db.execute(
            "INSERT INTO bm_user_roles(user_id,tenant_id,role,active) VALUES(?,?,'ADMIN',1) "
            "ON CONFLICT(user_id) DO UPDATE SET tenant_id=excluded.tenant_id,role='ADMIN',active=1",
            (int(user["id"]), int(tenant_id)),
        )
        db.commit()
        self.admin = self._login("admin", TEST_PASSWORD)

    def _return(self, client: ApiClient, prospect: dict, **overrides):
        return client.request("POST", f"/api/potential-customers/{prospect['id']}/return-to-raw", {
            "version": prospect["version"],
            "updated_at": prospect["updated_at"],
            "note": "Khách hẹn liên hệ lại sau",
            **overrides,
        })

    def _raw_rows(self, client: ApiClient | None = None) -> list[dict]:
        status, result = (client or self.admin).request("GET", "/api/generated/screens?route=%2Fcrm%2Fcustomer%2Fraw")
        self.assertEqual(status, 200, result)
        return result["data"]["records"]

    def _create_raw(self, name: str, *, branch_id: int | None = None, client: ApiClient | None = None):
        payload = {"route": "/crm/customer/raw", "data": {"full_name": name, "source": "QA"}}
        if branch_id is not None:
            payload["branch_id"] = branch_id
        return (client or self.admin).request("POST", "/api/generated/screens", payload)

    def test_raw_create_generates_and_advertises_next_customer_code(self) -> None:
        first_status, first = self._create_raw("QA raw generated code one", branch_id=self.branch_id)
        self.assertEqual(first_status, 201, first)
        first_code = first["data"].get("customer_code", "")
        self.assertRegex(first_code, r"^KH-TIEM-\d{8}-\d{4,}$")

        second_status, second = self._create_raw("QA raw generated code two", branch_id=self.branch_id)
        self.assertEqual(second_status, 201, second)
        second_code = second["data"].get("customer_code", "")
        self.assertRegex(second_code, r"^KH-TIEM-\d{8}-\d{4,}$")
        self.assertNotEqual(first_code, second_code)

        manual_status, manual = self.admin.request("POST", "/api/generated/screens", {
            "route": "/crm/customer/raw", "branch_id": self.branch_id,
            "data": {"customer_code": "QA-MANUAL-CODE-001", "full_name": "QA manual customer code"},
        })
        self.assertEqual(manual_status, 201, manual)
        self.assertEqual(manual["data"]["customer_code"], "QA-MANUAL-CODE-001")

        duplicate_status, duplicate = self.admin.request("POST", "/api/generated/screens", {
            "route": "/crm/customer/raw", "branch_id": self.branch_id,
            "data": {"customer_code": first_code, "full_name": "QA raw duplicate code"},
        })
        self.assertEqual(duplicate_status, 400, duplicate)
        self.assertIn("Mã khách hàng đã được sử dụng", duplicate["error"]["message"])

        duplicate_edit_status, duplicate_edit = self.admin.request(
            "POST", f"/api/generated/screens/{first['data']['id']}", {
                "route": "/crm/customer/raw",
                "data": {"customer_code": second_code},
            },
        )
        self.assertEqual(duplicate_edit_status, 400, duplicate_edit)

        spec_status, spec = self.admin.request(
            "GET", "/api/generated/screens?route=%2Fcrm%2Fcustomer%2Fraw",
        )
        self.assertEqual(spec_status, 200, spec)
        fields = spec["data"]["spec"]["form"]["fields"]
        code_field = next(field for field in fields if field["name"] == "customer_code")
        stale_suggestion = code_field.get("default_value", "")
        self.assertRegex(stale_suggestion, r"^KH-TIEM-\d{8}-\d{4,}$")
        self.assertNotIn(stale_suggestion, {first_code, second_code, manual["data"]["customer_code"]})
        advanced_status, advanced = self._create_raw("QA raw code suggestion consumed", branch_id=self.branch_id)
        self.assertEqual(advanced_status, 201, advanced)
        self.assertEqual(advanced["data"]["customer_code"], stale_suggestion)

        clients = [self.admin, self._login("admin", TEST_PASSWORD)]
        barrier = threading.Barrier(3)
        raced_results: list[tuple[int, dict]] = []
        def simultaneous_create(index: int, client: ApiClient) -> None:
            barrier.wait()
            raced_results.append(client.request("POST", "/api/generated/screens", {
                "route": "/crm/customer/raw", "branch_id": self.branch_id,
                "auto_customer_code": True,
                "data": {"customer_code": stale_suggestion, "full_name": f"QA raw simultaneous code {index}"},
            }))

        threads = [threading.Thread(target=simultaneous_create, args=(index, client)) for index, client in enumerate(clients, 1)]
        for thread in threads:
            thread.start()
        barrier.wait()
        for thread in threads:
            thread.join(timeout=5)
        self.assertTrue(all(not thread.is_alive() for thread in threads), "simultaneous creates should finish")
        self.assertEqual([status for status, _ in raced_results], [201, 201])
        raced_codes = [result["data"]["customer_code"] for _, result in raced_results]
        self.assertEqual(len(set(raced_codes)), 2)
        self.assertTrue(all(code != stale_suggestion for code in raced_codes))

        spec_status, spec = self.admin.request(
            "GET", "/api/generated/screens?route=%2Fcrm%2Fcustomer%2Fraw",
        )
        self.assertEqual(spec_status, 200, spec)
        fields = spec["data"]["spec"]["form"]["fields"]
        code_field = next(field for field in fields if field["name"] == "customer_code")
        self.assertNotIn(code_field["default_value"], {
            first_code, second_code, manual["data"]["customer_code"], advanced["data"]["customer_code"], *raced_codes,
        })

    def test_admin_raw_create_uses_single_branch_or_requires_explicit_selection(self) -> None:
        tenant_id, single_branch_id = self._create_tenant_branch("CRM raw single branch tenant")
        self._set_admin_tenant(tenant_id)
        status, created = self._create_raw("QA raw single branch default")
        self.assertEqual(status, 201, created)
        saved = self.server.service.db.execute(
            "SELECT tenant_id,branch_id FROM crm_route_records WHERE id=?", (created["data"]["id"],),
        ).fetchone()
        self.assertEqual(tuple(saved), (tenant_id, single_branch_id))

        status, second = self.admin.request("POST", "/api/branch-manager/branches", {
            "code": "CRM-RAW-QA-SECOND", "name": "CRM Raw Second Branch",
        })
        self.assertEqual(status, 201, second)
        second_branch_id = int(second["data"]["id"])
        missing_status, missing = self._create_raw("QA raw missing selected branch")
        self.assertEqual(missing_status, 400, missing)
        self.assertEqual(missing["error"]["code"], "BRANCH_REQUIRED")

        status, selected = self._create_raw("QA raw selected second branch", branch_id=second_branch_id)
        self.assertEqual(status, 201, selected)
        saved = self.server.service.db.execute(
            "SELECT tenant_id,branch_id FROM crm_route_records WHERE id=?", (selected["data"]["id"],),
        ).fetchone()
        self.assertEqual(tuple(saved), (tenant_id, second_branch_id))

        _, foreign_branch_id = self._create_tenant_branch("CRM raw foreign tenant")
        denied_status, denied = self._create_raw("QA raw foreign branch", branch_id=foreign_branch_id)
        self.assertEqual(denied_status, 403, denied)
        self.assertEqual(denied["error"]["code"], "SCOPE_DENIED")

    def test_admin_raw_create_fails_closed_when_tenant_has_no_branch(self) -> None:
        tenant = self.server.service.db.execute("INSERT INTO bm_tenants(name) VALUES(?)", ("CRM raw no branch",))
        self.server.service.db.commit()
        self._set_admin_tenant(int(tenant.lastrowid))
        status, result = self._create_raw("QA raw without any branch")
        self.assertEqual(status, 409, result)
        self.assertEqual(result["error"]["code"], "BRANCH_REQUIRED")
        self.assertEqual(self.server.service.db.execute(
            "SELECT COUNT(*) FROM crm_route_records WHERE route='/crm/customer/raw'",
        ).fetchone()[0], 0)

    def test_raw_create_persists_the_demo_customer_profile_fields(self) -> None:
        data = {
            "customer_code": "QA-RAW-CUSTOMER-001", "full_name": "QA Full Raw Profile", "gender": "Nữ",
            "date_of_birth": "2012-04-03", "identity_code": "QA-ID-001", "phone": "0900000001",
            "email": "raw-profile@example.test", "zalo": "raw-zalo", "facebook": "raw-facebook",
            "skype": "raw-skype", "city": "Hà Nội", "district": "Long Biên",
            "address": "Địa chỉ thử nghiệm", "birth_place": "Hà Nội", "source": "Website", "note": "Raw profile QA",
        }
        status, result = self.admin.request("POST", "/api/generated/screens", {
            "route": "/crm/customer/raw", "branch_id": self.branch_id, "data": data,
        })
        self.assertEqual(status, 201, result)
        self.assertEqual({key: result["data"][key] for key in data}, data)

        edit_status, edited = self.admin.request("POST", f"/api/generated/screens/{result['data']['id']}", {
            "route": "/crm/customer/raw", "data": {"address": "Địa chỉ đã sửa"},
        })
        self.assertEqual(edit_status, 200, edited)
        self.assertEqual(edited["data"]["address"], "Địa chỉ đã sửa")
        self.assertEqual(edited["data"]["customer_code"], "QA-RAW-CUSTOMER-001")

    def test_admin_and_sale_keep_read_access_to_legacy_unassigned_raw_rows(self) -> None:
        sale, _ = self._staff("crm_legacy_raw_reader", ["Nhân viên sale"])
        status, created = self._create_raw("QA legacy unassigned visible", branch_id=self.branch_id)
        self.assertEqual(status, 201, created)
        raw_id = int(created["data"]["id"])
        self.server.service.db.execute(
            "UPDATE crm_route_records SET branch_id=NULL WHERE id=? AND tenant_id=1", (raw_id,),
        )
        self.server.service.db.commit()

        self.assertEqual([row["id"] for row in self._raw_rows()], [raw_id])
        self.assertEqual([row["id"] for row in self._raw_rows(sale)], [raw_id])

    def test_branch_manager_can_select_only_an_assigned_raw_branch(self) -> None:
        status, second = self.admin.request("POST", "/api/branch-manager/branches", {
            "code": "CRM-RAW-QA-MANAGER-2", "name": "CRM Raw Manager Branch 2",
        })
        self.assertEqual(status, 201, second)
        second_branch_id = int(second["data"]["id"])
        status, foreign = self.admin.request("POST", "/api/branch-manager/branches", {
            "code": "CRM-RAW-QA-FOREIGN", "name": "CRM Raw Unassigned Branch",
        })
        self.assertEqual(status, 201, foreign)
        foreign_branch_id = int(foreign["data"]["id"])

        manager, manager_id = self._staff("crm_raw_branch_manager", ["Nhân viên sale"])
        db = self.server.service.db
        db.execute(
            "INSERT INTO bm_user_roles(user_id,tenant_id,role,active) VALUES(?,1,'BRANCH_MANAGER',1) "
            "ON CONFLICT(user_id) DO UPDATE SET tenant_id=1,role='BRANCH_MANAGER',active=1",
            (manager_id,),
        )
        for branch_id in (self.branch_id, second_branch_id):
            db.execute(
                "INSERT INTO bm_manager_assignments(tenant_id,branch_id,user_id,role,active) "
                "VALUES(1,?,?,'BRANCH_MANAGER',1)", (branch_id, manager_id),
            )
        db.commit()
        manager = self._login("crm_raw_branch_manager", "CrmReturnQA123")

        status, missing = self._create_raw("QA manager needs selected branch", client=manager)
        self.assertEqual(status, 400, missing)
        self.assertEqual(missing["error"]["code"], "BRANCH_REQUIRED")

        status, selected = self._create_raw("QA manager assigned branch", branch_id=second_branch_id, client=manager)
        self.assertEqual(status, 201, selected)
        saved_branch = self.server.service.db.execute(
            "SELECT tenant_id,branch_id FROM crm_route_records WHERE id=?", (selected["data"]["id"],),
        ).fetchone()
        self.assertEqual(tuple(saved_branch), (1, second_branch_id))

        status, denied = self._create_raw("QA manager foreign branch", branch_id=foreign_branch_id, client=manager)
        self.assertEqual(status, 403, denied)
        self.assertEqual(denied["error"]["code"], "SCOPE_DENIED")

    def test_admin_returns_full_contact_to_raw_and_retry_is_idempotent(self) -> None:
        prospect = self._prospect("QA Return to Raw")
        self.server.service.db.execute(
            "UPDATE potential_customers SET customer_code=?,gender=?,identity_code=?,zalo=?,facebook=?,skype=?,"
            "city=?,district=?,address=?,birth_place=? WHERE id=?",
            ("QA-RETURN-RAW-001", "Nữ", "QA-ID-RETURN-001", "qa-zalo", "qa-facebook", "qa-skype",
             "Hà Nội", "Long Biên", "Địa chỉ nguồn", "Hà Nội", prospect["id"]),
        )
        self.server.service.db.commit()
        status, followed = self.admin.request("POST", f"/api/potential-customers/{prospect['id']}/followups", {
            "action_type": "CALL", "outcome": "Chưa quyết định", "note": "Synthetic care history",
        })
        self.assertEqual(status, 201, followed)

        status, result = self._return(self.admin, prospect)
        self.assertEqual(status, 200, result)
        self.assertTrue(result["data"]["returned"])
        self.assertTrue(result["data"]["care_history_retained"])
        self.assertFalse(result["data"]["already_returned"])

        raw = next(row for row in self._raw_rows() if row["id"] == result["data"]["raw_record_id"])
        self.assertEqual(raw["data"]["full_name"], "QA Return to Raw")
        self.assertEqual(raw["data"]["phone"], "0900123456")
        self.assertEqual(raw["data"]["email"], "return-qa@example.test")
        self.assertEqual(raw["data"]["date_of_birth"], "2012-04-03")
        self.assertEqual(raw["data"]["customer_code"], "QA-RETURN-RAW-001")
        self.assertEqual(raw["data"]["gender"], "Nữ")
        self.assertEqual(raw["data"]["identity_code"], "QA-ID-RETURN-001")
        self.assertEqual(raw["data"]["zalo"], "qa-zalo")
        self.assertEqual(raw["data"]["facebook"], "qa-facebook")
        self.assertEqual(raw["data"]["skype"], "qa-skype")
        self.assertEqual(raw["data"]["city"], "Hà Nội")
        self.assertEqual(raw["data"]["district"], "Long Biên")
        self.assertEqual(raw["data"]["address"], "Địa chỉ nguồn")
        self.assertEqual(raw["data"]["birth_place"], "Hà Nội")
        self.assertEqual(raw["data"]["status"], "Bị trả lại")
        self.assertEqual(raw["data"]["conversion_note"], "Khách hẹn liên hệ lại sau")
        self.assertEqual(raw["data"]["note"], "Ghi chú gốc cần giữ")

        update_status, updated = self.admin.request("POST", f"/api/generated/screens/{raw['id']}", {
            "route": "/crm/customer/raw", "data": {"note": "Đã sửa sau khi trả hồ sơ"},
        })
        self.assertEqual(update_status, 200, updated)
        self.assertEqual(updated["data"]["customer_code"], "QA-RETURN-RAW-001")
        self.assertEqual(updated["data"]["note"], "Đã sửa sau khi trả hồ sơ")

        status, visible = self.admin.request("GET", "/api/potential-customers")
        self.assertEqual(status, 200, visible)
        self.assertNotIn(prospect["id"], [row["id"] for row in visible["data"]])
        return_row = self.server.service.db.execute(
            "SELECT raw_record_id FROM crm_potential_customer_returns WHERE potential_customer_id=?",
            (prospect["id"],),
        ).fetchone()
        self.assertEqual(return_row["raw_record_id"], result["data"]["raw_record_id"])
        self.assertEqual(self.server.service.db.execute(
            "SELECT parent_name FROM potential_customers WHERE id=?", (prospect["id"],),
        ).fetchone()[0], "Phụ huynh QA")
        self.assertEqual(self.server.service.db.execute(
            "SELECT COUNT(*) FROM potential_customer_followups WHERE potential_customer_id=?",
            (prospect["id"],),
        ).fetchone()[0], 1)

        retry_status, retry = self._return(self.admin, prospect)
        self.assertEqual(retry_status, 200, retry)
        self.assertTrue(retry["data"]["already_returned"])
        self.assertEqual(retry["data"]["raw_record_id"], result["data"]["raw_record_id"])
        self.assertEqual(sum(row["data"]["full_name"] == "QA Return to Raw" for row in self._raw_rows()), 1)

    def test_legacy_unassigned_prospect_return_defaults_to_sole_branch(self) -> None:
        self.server.service.db.execute(
            "UPDATE bm_branches SET status='inactive' WHERE tenant_id=1 AND id<>?", (self.branch_id,),
        )
        self.server.service.db.commit()
        prospect = self._prospect("QA Legacy Unassigned Return")
        self.server.service.db.execute("UPDATE potential_customers SET branch_id=NULL WHERE id=?", (prospect["id"],))
        self.server.service.db.execute(
            "DELETE FROM bm_entity_scopes WHERE entity='potential_customer' AND entity_id=?", (prospect["id"],),
        )
        self.server.service.db.commit()

        status, returned = self._return(self.admin, prospect)
        self.assertEqual(status, 200, returned)
        saved = self.server.service.db.execute(
            "SELECT tenant_id,branch_id FROM crm_route_records WHERE id=?", (returned["data"]["raw_record_id"],),
        ).fetchone()
        self.assertEqual(tuple(saved), (1, self.branch_id))

    def test_legacy_unassigned_prospect_return_requires_selection_for_multiple_branches(self) -> None:
        self.server.service.db.execute(
            "UPDATE bm_branches SET status='inactive' WHERE tenant_id=1 AND id<>?", (self.branch_id,),
        )
        self.server.service.db.commit()
        prospect = self._prospect("QA Legacy Unassigned Multi Branch Return")
        self.server.service.db.execute("UPDATE potential_customers SET branch_id=NULL WHERE id=?", (prospect["id"],))
        self.server.service.db.execute(
            "DELETE FROM bm_entity_scopes WHERE entity='potential_customer' AND entity_id=?", (prospect["id"],),
        )
        self.server.service.db.commit()
        status, second = self.admin.request("POST", "/api/branch-manager/branches", {
            "code": "CRM-RAW-RETURN-SECOND", "name": "CRM Raw Return Second Branch",
        })
        self.assertEqual(status, 201, second)
        second_branch_id = int(second["data"]["id"])

        missing_status, missing = self._return(self.admin, prospect)
        self.assertEqual(missing_status, 400, missing)
        self.assertEqual(missing["error"]["code"], "BRANCH_REQUIRED")
        self.assertEqual(self.server.service.db.execute(
            "SELECT deleted_at FROM potential_customers WHERE id=?", (prospect["id"],),
        ).fetchone()[0], None)

        selected_status, selected = self._return(self.admin, prospect, branch_id=second_branch_id)
        self.assertEqual(selected_status, 200, selected)
        saved = self.server.service.db.execute(
            "SELECT tenant_id,branch_id FROM crm_route_records WHERE id=?", (selected["data"]["raw_record_id"],),
        ).fetchone()
        self.assertEqual(tuple(saved), (1, second_branch_id))

    def test_only_assigned_sale_or_admin_can_return_an_assigned_prospect(self) -> None:
        owner, owner_id = self._staff("crm_return_owner", ["Nhân viên sale"])
        other, _ = self._staff("crm_return_other", ["Nhân viên sale"])
        manager, _ = self._staff("crm_return_manager", ["Quản lý khách hàng tiềm năng"])
        prospect = self._prospect("QA Assigned Return", owner_id)

        self.assertEqual(self._return(other, prospect)[0], 403)
        self.assertEqual(self._return(manager, prospect)[0], 403)
        self.assertEqual(self._raw_rows(), [])

        status, result = self._return(owner, prospect)
        self.assertEqual(status, 200, result)
        self.assertEqual(result["data"]["raw_record_id"], self._raw_rows()[0]["id"])
        self.assertEqual(self._raw_rows(owner)[0]["id"], result["data"]["raw_record_id"])

    def test_sale_raw_access_is_narrow_and_not_granted_to_training_only(self) -> None:
        owner, owner_id = self._staff("crm_return_raw_owner", ["Nhân viên sale"])
        training, _ = self._staff("crm_return_raw_training", ["Quản lý đào tạo"])
        prospect = self._prospect("QA Raw Access Scope", owner_id)
        self.assertEqual(self._return(owner, prospect)[0], 200)

        self.assertEqual(self._raw_rows(owner)[0]["data"]["full_name"], "QA Raw Access Scope")
        self.assertEqual(owner.request("GET", "/api/generated/screens?route=%2Fcrm%2Fdiscount")[0], 403)
        self.assertEqual(training.request("GET", "/api/generated/screens?route=%2Fcrm%2Fcustomer%2Fraw")[0], 403)

    def test_raw_return_and_crud_are_isolated_between_tenants(self) -> None:
        tenant_id, branch_id = self._create_tenant_branch("CRM Return Tenant B")
        self._set_admin_tenant(tenant_id)
        prospect = self._prospect("QA Tenant B Return", branch_id=branch_id)

        self._set_admin_tenant(1)
        denied_status, denied = self._return(self.admin, prospect)
        self.assertIn(denied_status, {403, 404}, denied)
        self.assertEqual(self._raw_rows(), [])
        self.assertIsNone(self.server.service.db.execute(
            "SELECT raw_record_id FROM crm_potential_customer_returns WHERE potential_customer_id=?",
            (prospect["id"],),
        ).fetchone())

        self._set_admin_tenant(tenant_id)
        status, returned = self._return(self.admin, prospect)
        self.assertEqual(status, 200, returned)
        raw_record = returned["data"]["raw_record"]
        raw_id = int(raw_record["id"])
        scope = self.server.service.db.execute(
            "SELECT tenant_id,branch_id FROM crm_route_records WHERE id=?", (raw_id,),
        ).fetchone()
        self.assertEqual(tuple(scope), (tenant_id, branch_id))
        self.assertIn(raw_id, [row["id"] for row in self._raw_rows()])

        self._set_admin_tenant(1)
        self.assertNotIn(raw_id, [row["id"] for row in self._raw_rows()])
        update_status, _ = self.admin.request("POST", f"/api/generated/screens/{raw_id}", {
            "route": "/crm/customer/raw", "data": {"full_name": "Cross tenant edit"},
        })
        self.assertEqual(update_status, 404)
        delete_status, _ = self.admin.request(
            "DELETE",
            f"/api/generated/screens/{raw_id}?route=%2Fcrm%2Fcustomer%2Fraw&updated_at={quote(raw_record['updated_at'])}",
        )
        self.assertEqual(delete_status, 404)

        self._set_admin_tenant(tenant_id)
        visible = next(row for row in self._raw_rows() if row["id"] == raw_id)
        self.assertEqual(visible["data"]["full_name"], "QA Tenant B Return")

    def test_branch_manager_cannot_return_or_mutate_other_branch_raw_record(self) -> None:
        status, other_branch = self.admin.request("POST", "/api/branch-manager/branches", {
            "code": "CRM-RETURN-QA-OTHER", "name": "CRM Return Other Branch",
        })
        self.assertEqual(status, 201, other_branch)
        other_branch_id = int(other_branch["data"]["id"])
        manager, manager_id = self._staff("crm_return_branch_manager", ["Nhân viên sale"])
        self.server.service.db.execute(
            "INSERT INTO bm_user_roles(user_id,tenant_id,role,active) VALUES(?,1,'BRANCH_MANAGER',1) "
            "ON CONFLICT(user_id) DO UPDATE SET tenant_id=1,role='BRANCH_MANAGER',active=1",
            (manager_id,),
        )
        self.server.service.db.execute(
            "INSERT INTO bm_manager_assignments(tenant_id,branch_id,user_id,role,active) VALUES(1,?,?, 'BRANCH_MANAGER',1)",
            (self.branch_id, manager_id),
        )
        self.server.service.db.commit()
        manager = self._login("crm_return_branch_manager", "CrmReturnQA123")

        foreign_prospect = self._prospect("QA Other Branch Return", manager_id, branch_id=other_branch_id)
        mapped_branch = self.server.service.db.execute(
            "SELECT branch_id FROM bm_entity_scopes WHERE entity='potential_customer' AND entity_id=?",
            (foreign_prospect["id"],),
        ).fetchone()
        self.assertEqual(int(mapped_branch["branch_id"]), other_branch_id)
        denied_status, denied = self._return(manager, foreign_prospect)
        self.assertIn(denied_status, {403, 404}, denied)
        self.assertEqual(self._raw_rows(manager), [])

        status, admin_returned = self._return(self.admin, foreign_prospect)
        self.assertEqual(status, 200, admin_returned)
        foreign_raw = admin_returned["data"]["raw_record"]
        foreign_raw_id = int(foreign_raw["id"])
        self.assertNotIn(foreign_raw_id, [row["id"] for row in self._raw_rows(manager)])
        update_status, _ = manager.request("POST", f"/api/generated/screens/{foreign_raw_id}", {
            "route": "/crm/customer/raw", "data": {"full_name": "Cross branch edit"},
        })
        self.assertEqual(update_status, 404)
        delete_status, _ = manager.request(
            "DELETE",
            f"/api/generated/screens/{foreign_raw_id}?route=%2Fcrm%2Fcustomer%2Fraw&updated_at={quote(foreign_raw['updated_at'])}",
        )
        self.assertEqual(delete_status, 404)

        own_prospect = self._prospect("QA Assigned Branch Return", manager_id)
        status, returned = self._return(manager, own_prospect)
        self.assertEqual(status, 200, returned)
        raw_id = int(returned["data"]["raw_record_id"])
        visible_ids = [row["id"] for row in self._raw_rows(manager)]
        self.assertIn(raw_id, visible_ids)
        self.assertNotIn(foreign_raw_id, visible_ids)

    def test_existing_route_store_schema_migrates_without_losing_legacy_rows(self) -> None:
        db = sqlite3.connect(":memory:")
        try:
            db.execute(
                "CREATE TABLE crm_route_records (id INTEGER PRIMARY KEY AUTOINCREMENT, route TEXT NOT NULL, "
                "payload_json TEXT NOT NULL, created_by TEXT NOT NULL, deleted_at TEXT, "
                "created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)"
            )
            db.execute(
                "INSERT INTO crm_route_records(route,payload_json,created_by) VALUES(?,?,?)",
                ("/crm/customer/raw", '{"full_name":"Legacy Raw QA"}', "legacy test"),
            )
            store = CRMRoutesStore(db)
            columns = {str(row[1]) for row in db.execute("PRAGMA table_info(crm_route_records)")}
            self.assertTrue({"tenant_id", "branch_id"}.issubset(columns))
            tenant_one = store.list(
                "/crm/customer/raw", role="ADMIN",
                scope=RouteRecordScope(tenant_id=1, include_legacy_tenant_one=True),
            )
            tenant_two = store.list(
                "/crm/customer/raw", role="ADMIN",
                scope=RouteRecordScope(tenant_id=2),
            )
            self.assertEqual([row["full_name"] for row in tenant_one], ["Legacy Raw QA"])
            self.assertEqual(tenant_two, [])
        finally:
            db.close()

    def test_return_requires_fresh_concurrency_token_and_rejects_stale_form(self) -> None:
        prospect = self._prospect("QA Return Conflict")
        status, missing = self.admin.request("POST", f"/api/potential-customers/{prospect['id']}/return-to-raw", {"note": ""})
        self.assertEqual(status, 428, missing)
        status, stale = self._return(self.admin, prospect, version=prospect["version"] - 1)
        self.assertEqual(status, 409, stale)
        self.assertEqual(self._raw_rows(), [])
        status, current = self.admin.request("GET", "/api/potential-customers")
        self.assertIn(prospect["id"], [row["id"] for row in current["data"]])

    def test_concurrent_retries_create_one_linked_raw_record(self) -> None:
        prospect = self._prospect("QA Concurrent Return")
        clients = (self.admin, self._login("admin", TEST_PASSWORD))
        barrier = threading.Barrier(2)
        results: list[tuple[int, dict]] = []
        result_lock = threading.Lock()

        def submit(client: ApiClient) -> None:
            barrier.wait()
            response = self._return(client, prospect)
            with result_lock:
                results.append(response)

        workers = [threading.Thread(target=submit, args=(client,)) for client in clients]
        for worker in workers:
            worker.start()
        for worker in workers:
            worker.join(timeout=10)
        self.assertTrue(all(not worker.is_alive() for worker in workers))
        self.assertEqual([status for status, _ in results], [200, 200])
        self.assertEqual(len({result["data"]["raw_record_id"] for _, result in results}), 1)
        self.assertEqual(sum(row["data"]["full_name"] == "QA Concurrent Return" for row in self._raw_rows()), 1)


if __name__ == "__main__":
    unittest.main()
