from __future__ import annotations

import tempfile
import threading
import unittest
from pathlib import Path

from app import create_server
from modules.permissions import STAFF_PERMISSION_GROUPS, route_allowed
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

    def test_sale_only_staff_cannot_open_finance_or_training(self) -> None:
        status, payload = self.admin.request("POST", "/api/staff", {
            "fullname": "Sale Only QA", "username": "sale_only_qa",
            "email": "sale-only-qa@example.test", "password": "SaleOnlyPassword123",
            "branch_id": self.branch_id, "roles": ["Nhân viên sale"],
        })
        self.assertEqual(status, 201, payload)
        sale = ApiClient(self.server)
        status, payload = sale.request("POST", "/api/auth/login", {
            "login": "sale_only_qa", "password": "SaleOnlyPassword123",
        })
        self.assertEqual(status, 200, payload)
        self.assertEqual(sale.request("GET", "/api/screen-specs?route=/sale/bill/index")[0], 200)
        for route in ("/finance/spend/index", "/training/class", "/center/staff"):
            with self.subTest(route=route):
                self.assertEqual(sale.request("GET", f"/api/screen-specs?route={route}")[0], 403)
        self.assertEqual(sale.request("GET", "/api/finance/spends")[0], 403)
        self.assertEqual(sale.request("GET", "/api/finance/revenues")[0], 403)
        self.assertEqual(sale.request("GET", "/api/staff")[0], 403)
        for path in ("/api/classes", "/api/attendance", "/api/teachers", "/api/surveys"):
            with self.subTest(path=path):
                self.assertEqual(sale.request("GET", path)[0], 403)
        for path in ("/api/export/classes", "/api/export/teachers", "/api/export/surveys"):
            with self.subTest(path=path):
                self.assertEqual(sale.request_raw("GET", path)[0], 403)
        # Sale contracts and bills use the student directory as a customer
        # lookup, so that shared read remains available.
        self.assertEqual(sale.request("GET", "/api/students")[0], 200)
        status, promotion = self.admin.request("POST", "/api/generated/screens", {
            "route": "/crm/discount", "data": {
                "code": "SALE-PROMO-QA", "discount_name": "Ưu đãi cho Sale", "start_date": "2026-11-30",
            },
        })
        self.assertEqual(status, 201, promotion)
        self.assertEqual(sale.request("GET", "/api/generated/screens?route=/crm/discount")[0], 403)
        status, discounts = sale.request("GET", "/api/finance/contract-discounts")
        self.assertEqual(status, 200, discounts)
        self.assertIn({"value": str(promotion["data"]["id"]), "label": "Ưu đãi cho Sale"}, discounts["data"])
        self.assertTrue(all(set(item) == {"value", "label"} for item in discounts["data"]))
        status, options = sale.request("GET", "/api/staff-options")
        self.assertEqual(status, 200, options)
        self.assertTrue(any(item["full_name"] == "Sale Only QA" for item in options["data"]))
        self.assertTrue(all(set(item) == {"id", "full_name"} for item in options["data"]))
        self.assertEqual(sale.request("GET", "/api/report-engine?route=/report/training/attendance")[0], 403)
        self.assertEqual(sale.request("GET", "/api/reports/run?route=/report/finance/revenue_center")[0], 403)
        self.assertEqual(sale.request("POST", "/api/generated/screens", {
            "route": "/center/options", "data": {"name": "forbidden"},
        })[0], 403)
        self.assertEqual(sale.request("POST", "/api/classes", {"code": "DENIED-CLASS"})[0], 403)
        self.assertEqual(sale.request("POST", "/api/course-skills", {"name": "Denied"})[0], 403)
        self.assertEqual(sale.request("POST", "/api/teachers", {"username": "denied_teacher"})[0], 403)
        self.assertEqual(sale.request("POST", "/api/pending-enrollments", {
            "customer_name": "Sale QA Pending",
        })[0], 201)
        self.assertEqual(sale.request("POST", "/api/finance/spends", {
            "code": "DENIED-SPEND", "spend_date": "2026-11-30", "center_id": "test",
            "center_name": "Test", "content": "Should fail", "category": "Vận hành",
            "amount_vnd": 1, "payment_method": "cash",
        })[0], 403)

    def test_training_without_enrollment_cannot_mutate_waitlist(self) -> None:
        status, payload = self.admin.request("POST", "/api/staff", {
            "fullname": "Training QA", "username": "training_limited_qa",
            "email": "training-limited-qa@example.test", "password": "TrainingOnlyPassword123",
            "branch_id": self.branch_id, "roles": ["Đào tạo không ghi danh"],
        })
        self.assertEqual(status, 201, payload)
        training = ApiClient(self.server)
        status, payload = training.request("POST", "/api/auth/login", {
            "login": "training_limited_qa", "password": "TrainingOnlyPassword123",
        })
        self.assertEqual(status, 200, payload)
        self.assertEqual(training.request("GET", "/api/screen-specs?route=/training/class")[0], 200)
        self.assertEqual(training.request("GET", "/api/screen-specs?route=/training/confirm")[0], 200)
        self.assertEqual(training.request("GET", "/api/enrollment-confirmations")[0], 200)
        self.assertEqual(training.request("POST", "/api/enrollment-confirmations", {})[0], 400)
        self.assertEqual(training.request("GET", "/api/screen-specs?route=/training/pending_enrollment/index")[0], 403)
        self.assertEqual(training.request("POST", "/api/pending-enrollments", {
            "customer_name": "Denied enrollment",
        })[0], 403)

    def test_center_manager_creates_staff_scoped_to_own_groups(self) -> None:
        status, payload = self.admin.request("POST", "/api/staff", {
            "fullname": "Center Manager QA", "username": "center_manager_qa",
            "email": "center-manager-qa@example.test", "password": "CenterManagerQA123",
            "branch_id": self.branch_id, "roles": ["Quản lý trung tâm"],
        })
        self.assertEqual(status, 201, payload)
        manager = ApiClient(self.server)
        status, payload = manager.request("POST", "/api/auth/login", {
            "login": "center_manager_qa", "password": "CenterManagerQA123",
        })
        self.assertEqual(status, 200, payload)

        # Cannot grant a permission group the manager itself does not hold.
        status, payload = manager.request("POST", "/api/staff", {
            "fullname": "Escalated QA", "username": "escalated_qa",
            "email": "escalated-qa@example.test", "password": "EscalatedQAPassword123",
            "branch_id": self.branch_id, "roles": ["Quản lý trung tâm", "Quản lý tài chính"],
        })
        self.assertEqual(status, 403, payload)
        self.assertEqual(payload["error"]["code"], "FORBIDDEN")
        self.assertIsNone(self.server.service.db.execute(
            "SELECT id FROM users WHERE username='escalated_qa'",
        ).fetchone())

        # Cannot mint a BRANCH_MANAGER account; only ADMIN may do that.
        status, payload = manager.request("POST", "/api/staff", {
            "fullname": "Escalated Manager QA", "username": "escalated_manager_qa",
            "email": "escalated-manager-qa@example.test", "password": "EscalatedManagerQA123",
            "branch_id": self.branch_id, "roles": ["Quản lý trung tâm"], "role": "BRANCH_MANAGER",
        })
        self.assertEqual(status, 403, payload)
        self.assertEqual(payload["error"]["code"], "FORBIDDEN")
        self.assertIsNone(self.server.service.db.execute(
            "SELECT id FROM users WHERE username='escalated_manager_qa'",
        ).fetchone())

        # A subset of the manager's own groups succeeds.
        status, payload = manager.request("POST", "/api/staff", {
            "fullname": "Delegated QA", "username": "delegated_qa",
            "email": "delegated-qa@example.test", "password": "DelegatedQAPassword123",
            "branch_id": self.branch_id, "roles": ["Quản lý trung tâm"],
        })
        self.assertEqual(status, 201, payload)
        self.assertEqual(self.server.service.db.execute(
            "SELECT role FROM users WHERE id=?", (payload["data"]["id"],),
        ).fetchone()["role"], "STAFF")

    def test_customer_support_cannot_open_crm_dashboard(self) -> None:
        group = ("Hỗ trợ khách hàng",)
        self.assertTrue(route_allowed("STAFF", "/cso/customer-care", group))
        self.assertFalse(route_allowed("STAFF", "/dashboard/crm", group))

    def test_training_manager_routes_match_demo_single_group_account(self) -> None:
        group = ("Quản lý đào tạo",)
        for route in (
            "/survey", "/survey/create_survey", "/setup/classroom", "/setup/facility",
            "/center/holiday/index", "/setup/daily-evaluation", "/setup/criteria",
            "/training/tool/index", "/report/training/attendance", "/report/teacher/index",
            "/center/student/index", "/center/teacher", "/center/parent/index",
        ):
            with self.subTest(route=route):
                self.assertTrue(route_allowed("STAFF", route, group))
        for route in ("/center/manager/index", "/center/staff", "/center/options", "/finance/spend/index"):
            with self.subTest(route=route):
                self.assertFalse(route_allowed("STAFF", route, group))

    def test_each_single_group_has_matching_screen_and_write_boundary(self) -> None:
        # These requests exercise the HTTP boundary, not just the SPA menu
        # projection. Invalid empty bodies must reach validation only when the
        # actor holds a group allowed to write that resource.
        cases = (
            ("Quản lý khách hàng tiềm năng", "/crm/potential/index", "/api/potential-customers"),
            ("Hỗ trợ khách hàng", "/cso/customer-care", "/api/call-history"),
            ("Quản lý tài chính", "/finance/spend/index", "/api/finance/spends"),
            ("Nhân viên sale", "/sale/potential/index", "/api/pending-enrollments"),
            ("Quản lý trung tâm", "/center/staff", "/api/staff"),
            ("Quản lý đào tạo", "/training/class", "/api/classes"),
            ("Đào tạo không ghi danh", "/training/attendance", "/api/attendance"),
        )
        actors = {}
        for index, (group, _route, _write) in enumerate(cases):
            username = f"single_group_{index}"
            status, payload = self.admin.request("POST", "/api/staff", {
                "fullname": group, "username": username,
                "email": f"{username}@example.test", "password": "SingleGroupQA123",
                "branch_id": self.branch_id, "roles": [group],
            })
            self.assertEqual(status, 201, payload)
            actor = ApiClient(self.server)
            self.assertEqual(actor.request("POST", "/api/auth/login", {
                "login": username, "password": "SingleGroupQA123",
            })[0], 200)
            actors[group] = actor

        for group, route, write in cases:
            actor = actors[group]
            with self.subTest(group=group, route=route):
                self.assertEqual(actor.request("GET", f"/api/screen-specs?route={route}")[0], 200)
                # A different domain's screen and API must both reject this
                # account, even though it is a valid logged-in STAFF user.
                forbidden_route = "/finance/spend/index" if group != "Quản lý tài chính" else "/training/class"
                forbidden_api = "/api/finance/spends" if group != "Quản lý tài chính" else "/api/classes"
                self.assertEqual(actor.request("GET", f"/api/screen-specs?route={forbidden_route}")[0], 403)
                self.assertEqual(actor.request("POST", forbidden_api, {})[0], 403)
                write_status, write_payload = actor.request("POST", write, {})
                self.assertNotEqual(write_status, 403, write_payload)
                self.assertLess(write_status, 500, write_payload)

        for group, route, read in (
            ("Quản lý trung tâm", "/center/staff", "/api/staff"),
            ("Quản lý đào tạo", "/training/class", "/api/classes"),
            ("Đào tạo không ghi danh", "/training/attendance", "/api/attendance"),
            ("Hỗ trợ khách hàng", "/cso/customer-care", "/api/surveys"),
            ("Hỗ trợ khách hàng", "/cso/customer-care", "/api/classes"),
        ):
            with self.subTest(group=group, read=read):
                self.assertEqual(actors[group].request("GET", f"/api/screen-specs?route={route}")[0], 200)
                self.assertEqual(actors[group].request("GET", read)[0], 200)


if __name__ == "__main__":
    unittest.main()
