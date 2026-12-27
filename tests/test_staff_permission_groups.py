from __future__ import annotations

import json
import tempfile
import threading
import unittest
from pathlib import Path
from urllib.parse import quote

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

    def test_admin_can_edit_validated_groups_with_concurrency_and_audit(self) -> None:
        self.assertEqual(len(STAFF_PERMISSION_GROUPS), 9)
        body = {
            "fullname": "Group QA", "username": "group_qa", "email": "group-qa@example.test",
            "password": "GroupQAPassword123", "branch_id": self.branch_id,
            "roles": ["Quản lý trung tâm", "Nhân viên sale", "Giám đốc trung tâm"],
        }
        status, payload = self.admin.request("POST", "/api/staff", body)
        self.assertEqual(status, 201, payload)
        row = payload["data"]
        self.assertEqual(row["roles"], body["roles"])
        self.assertEqual(self.server.service.db.execute(
            "SELECT role FROM users WHERE id=?", (row["id"],),
        ).fetchone()["role"], "STAFF")

        existing_session = ApiClient(self.server)
        status, payload = existing_session.request("POST", "/api/auth/login", {
            "login": "group_qa", "password": "GroupQAPassword123",
        })
        self.assertEqual(status, 200, payload)
        self.assertEqual(existing_session.request("GET", "/api/auth/me")[1]["user"]["permission_groups"], body["roles"])

        status, payload = self.admin.request("POST", f"/api/staff/{row['id']}", {
            "version": row["version"], "roles": [" Quản lý tài chính ", "Quản lý tài chính", "Giám đốc trung tâm"],
        })
        self.assertEqual(status, 200, payload)
        self.assertEqual(payload["data"]["roles"], ["Quản lý tài chính", "Giám đốc trung tâm"])
        self.assertEqual(
            existing_session.request("GET", "/api/auth/me")[1]["user"]["permission_groups"],
            ["Quản lý tài chính", "Giám đốc trung tâm"],
            "an existing session should immediately use the saved groups from the current user row",
        )
        status, payload = self.admin.request("GET", f"/api/staff/{row['id']}")
        self.assertEqual(status, 200, payload)
        self.assertEqual(payload["data"]["roles"], ["Quản lý tài chính", "Giám đốc trung tâm"])
        audit = self.server.service.db.execute(
            "SELECT metadata_json FROM audit_events WHERE entity='staff' AND entity_id=? ORDER BY id DESC LIMIT 1",
            (str(row["id"]),),
        ).fetchone()
        self.assertEqual(json.loads(audit["metadata_json"])["roles"], ["Quản lý tài chính", "Giám đốc trung tâm"])

        status, payload = self.admin.request("POST", f"/api/staff/{row['id']}", {
            "version": row["version"], "roles": ["Quản lý trung tâm"],
        })
        self.assertEqual(status, 409, f"stale edits must not overwrite a newer permission update: {payload}")
        self.assertEqual(self.admin.request("GET", f"/api/staff/{row['id']}")[1]["data"]["roles"], ["Quản lý tài chính", "Giám đốc trung tâm"])

        current = self.admin.request("GET", f"/api/staff/{row['id']}")[1]["data"]
        status, payload = self.admin.request("POST", f"/api/staff/{row['id']}", {
            "version": current["version"], "roles": ["Nhân viên chăm sóc khách hàng"],
        })
        self.assertEqual(status, 400, payload)
        self.assertEqual(payload["error"]["code"], "VALIDATION_ERROR")
        self.assertEqual(self.admin.request("GET", f"/api/staff/{row['id']}")[1]["data"]["roles"], ["Quản lý tài chính", "Giám đốc trung tâm"])

        status, payload = self.admin.request("POST", "/api/staff", {
            **body, "username": "group_qa_invalid", "email": "group-qa-invalid@example.test",
            "roles": ["Nhân viên chăm sóc khách hàng"],
        })
        self.assertEqual(status, 400, payload)
        self.assertEqual(payload["error"]["code"], "VALIDATION_ERROR")

    def test_staff_manager_can_edit_only_groups_it_holds_and_admin_cannot_apply_groups_to_branch_manager(self) -> None:
        status, manager_payload = self.admin.request("POST", "/api/staff", {
            "fullname": "Group Manager", "username": "group_manager", "email": "group-manager@example.test",
            "password": "GroupManagerPassword123", "branch_id": self.branch_id,
            "roles": ["Quản lý trung tâm", "Quản lý đào tạo", "Giám đốc trung tâm"],
        })
        self.assertEqual(status, 201, manager_payload)
        status, target_payload = self.admin.request("POST", "/api/staff", {
            "fullname": "Managed Staff", "username": "managed_staff", "email": "managed-staff@example.test",
            "password": "ManagedStaffPassword123", "branch_id": self.branch_id,
            "roles": ["Quản lý trung tâm"],
        })
        self.assertEqual(status, 201, target_payload)

        manager = ApiClient(self.server)
        status, payload = manager.request("POST", "/api/auth/login", {
            "login": "group_manager", "password": "GroupManagerPassword123",
        })
        self.assertEqual(status, 200, payload)
        status, created_by_manager = manager.request("POST", "/api/staff", {
            "fullname": "Multi Group Staff", "username": "multi_group_staff",
            "email": "multi-group-staff@example.test", "password": "MultiGroupStaffPassword123",
            "branch_id": self.branch_id, "roles": ["Quản lý trung tâm", "Quản lý đào tạo"],
        })
        self.assertEqual(status, 201, created_by_manager)
        self.assertEqual(created_by_manager["data"]["roles"], ["Quản lý trung tâm", "Quản lý đào tạo"])
        status, outside_target = self.admin.request("POST", "/api/staff", {
            "fullname": "Outside Permission Staff", "username": "outside_permission_staff",
            "email": "outside-permission-staff@example.test", "password": "OutsidePermissionPassword123",
            "branch_id": self.branch_id, "roles": ["Nhân viên sale"],
        })
        self.assertEqual(status, 201, outside_target)
        status, director_target = self.admin.request("POST", "/api/staff", {
            "fullname": "Director Scoped Staff", "username": "director_scoped_staff",
            "email": "director-scoped-staff@example.test", "password": "DirectorScopedPassword123",
            "branch_id": self.branch_id, "roles": ["Quản lý trung tâm", "Giám đốc trung tâm"],
        })
        self.assertEqual(status, 201, director_target)
        status, forbidden_director = manager.request("POST", "/api/staff", {
            "fullname": "Forbidden Director Grant", "username": "forbidden_director_grant",
            "email": "forbidden-director@example.test", "password": "ForbiddenDirectorPassword123",
            "branch_id": self.branch_id, "roles": ["Quản lý trung tâm", "Giám đốc trung tâm"],
        })
        self.assertEqual(status, 403, forbidden_director)
        self.assertIsNone(self.server.service.db.execute(
            "SELECT 1 FROM users WHERE username='forbidden_director_grant'",
        ).fetchone(), "a rejected director grant must not leave a partial user row")
        status, edited_target = manager.request("POST", f"/api/staff/{target_payload['data']['id']}", {
            "version": target_payload["data"]["version"],
            "roles": ["Quản lý trung tâm", "Quản lý đào tạo"],
        })
        self.assertEqual(status, 200, edited_target)
        self.assertEqual(edited_target["data"]["roles"], ["Quản lý trung tâm", "Quản lý đào tạo"])

        for roles in (
            ["Quản lý trung tâm", "Nhân viên sale"],
            ["Quản lý trung tâm", "Giám đốc trung tâm"],
        ):
            with self.subTest(roles=roles):
                status, payload = manager.request("POST", f"/api/staff/{target_payload['data']['id']}", {
                    "version": edited_target["data"]["version"], "roles": roles,
                })
                self.assertEqual(status, 403, payload)
        self.assertEqual(
            self.admin.request("GET", f"/api/staff/{target_payload['data']['id']}")[1]["data"]["roles"],
            ["Quản lý trung tâm", "Quản lý đào tạo"],
        )
        status, payload = manager.request("POST", f"/api/staff/{outside_target['data']['id']}", {
            "version": outside_target["data"]["version"], "roles": ["Nhân viên sale"],
        })
        self.assertEqual(status, 403, payload)
        status, payload = manager.request("POST", f"/api/staff/{director_target['data']['id']}", {
            "version": director_target["data"]["version"], "fullname": "Attempted director edit",
        })
        self.assertEqual(status, 403, payload)
        self.assertEqual(
            self.admin.request("GET", f"/api/staff/{director_target['data']['id']}")[1]["data"]["fullname"],
            "Director Scoped Staff",
            "a staff manager must not edit a target carrying the director group even if the actor has that group",
        )

        status, branch_manager = self.admin.request("POST", "/api/staff", {
            "fullname": "Branch Manager", "username": "branch_manager_qa", "email": "branch-manager-qa@example.test",
            "password": "BranchManagerPassword123", "branch_id": self.branch_id, "role": "BRANCH_MANAGER",
        })
        self.assertEqual(status, 201, branch_manager)
        status, payload = self.admin.request("POST", f"/api/staff/{branch_manager['data']['id']}", {
            "version": branch_manager["data"]["version"], "roles": ["Quản lý trung tâm"],
        })
        self.assertEqual(status, 400, payload)
        self.assertEqual(payload["error"]["code"], "PERMISSIONS_NOT_APPLICABLE")
        row = self.server.service.db.execute("SELECT role,permissions_json FROM users WHERE id=?", (branch_manager["data"]["id"],)).fetchone()
        self.assertEqual(row["role"], "BRANCH_MANAGER")
        self.assertEqual(json.loads(row["permissions_json"]), [])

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
        self.assertEqual(sale.request("GET", "/api/finance/bills")[0], 200)
        self.assertEqual(sale.request("GET", "/api/finance/bill-classes")[0], 200)
        self.assertEqual(sale.request("POST", "/api/finance/bills", {})[0], 400)
        self.assertEqual(sale.request("POST", "/api/finance/bills/1", {})[0], 403)
        self.assertEqual(sale.request("POST", "/api/finance/bills/1/confirm", {})[0], 403)
        self.assertEqual(sale.request("POST", "/api/finance/contracts", {})[0], 403)
        self.assertEqual(sale.request("POST", "/api/finance/contracts/1", {})[0], 403)
        self.assertEqual(sale.request("GET", "/api/finance/spends")[0], 403)
        self.assertEqual(sale.request("GET", "/api/finance/revenues")[0], 403)
        self.assertEqual(sale.request("GET", "/api/finance/contracts")[0], 200)
        self.assertEqual(sale.request("GET", "/api/finance/bills")[0], 200)
        for method, path in (
            ("POST", "/api/finance/contracts"),
            ("POST", "/api/finance/contracts/1"),
            ("POST", "/api/finance/bills/1"),
            ("POST", "/api/finance/contract/upload/commit"),
            ("DELETE", "/api/finance/contracts/1"),
            ("DELETE", "/api/finance/bills/1"),
        ):
            with self.subTest(method=method, path=path):
                self.assertEqual(sale.request(method, path, {})[0], 403)
        self.assertEqual(sale.request("GET", "/api/staff")[0], 403)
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
        for method, path, body in (
            ("POST", "/api/classes/import", {"rows": []}),
            ("POST", "/api/classes/workflow", {"student_ids": [1]}),
            ("POST", "/api/classes/1/enrollments", {"student_id": 1}),
            ("POST", "/api/classes/1/enrollments/1", {"status": "ENROLLED"}),
            ("POST", "/api/enrollment-confirmations", {"id": 1, "status": "APPROVED"}),
            ("POST", "/api/students", {"full_name": "Sale denied student"}),
            ("DELETE", "/api/students/1", {}),
            ("DELETE", "/api/finance/contracts/1", {}),
        ):
            with self.subTest(method=method, path=path):
                self.assertEqual(sale.request(method, path, body)[0], 403)
        self.assertEqual(sale.request("GET", "/api/attendance/departure")[0], 403)
        self.assertEqual(sale.request("POST", "/api/attendance/departure", {
            "class_id": 1, "timetable_id": 1, "student_id": 1, "departure_status": "RETURNED",
        })[0], 403)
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

    def test_sale_can_prepare_unpaid_invoice_but_cannot_record_or_approve_payment(self) -> None:
        status, sale_staff = self.admin.request("POST", "/api/staff", {
            "fullname": "Invoice Preparer QA", "username": "invoice_preparer_qa",
            "email": "invoice-preparer-qa@example.test", "password": "InvoicePreparerQA123",
            "branch_id": self.branch_id, "roles": ["Nhân viên sale"],
        })
        self.assertEqual(status, 201, sale_staff)
        status, lead = self.admin.request("POST", "/api/potential-customers", {
            "full_name": "Invoice Draft QA", "phone": "0900000088", "branch_id": self.branch_id,
            "sale_owner_user_id": sale_staff["data"]["id"],
        })
        self.assertEqual(status, 201, lead)
        sale = ApiClient(self.server)
        self.assertEqual(sale.request("POST", "/api/auth/login", {
            "login": "invoice_preparer_qa", "password": "InvoicePreparerQA123",
        })[0], 200)

        status, draft = sale.request("POST", "/api/finance/bills", {
            "invoice_code": "SALE-DRAFT-QA-1", "invoice_date": "2026-12-24",
            "customer_type": "LEAD", "customer_id": lead["data"]["id"],
            "lines": [{"description": "Học phí khóa học", "quantity": 1, "unit_price": 1250000, "discount": 0}],
            "payments": [], "due_dates": [], "confirmation_status": "PENDING",
        })
        self.assertEqual(status, 201, draft)
        self.assertEqual(draft["data"]["confirmation_status"], "PENDING")
        self.assertEqual(draft["data"]["payment_amount"], 0)
        self.assertEqual(draft["data"]["total_amount"], 1250000)
        self.assertEqual(sale.request("GET", f"/api/finance/bills/{draft['data']['id']}")[0], 200)

        status, paid_attempt = sale.request("POST", "/api/finance/bills", {
            "invoice_code": "SALE-PAID-QA-1", "invoice_date": "2026-12-24",
            "customer_type": "LEAD", "customer_id": lead["data"]["id"],
            "lines": [{"description": "Học phí khóa học", "quantity": 1, "unit_price": 1250000, "discount": 0}],
            "payments": [{"method": "cash", "amount": 100000}], "due_dates": [],
            "confirmation_status": "PENDING",
        })
        self.assertEqual(status, 403, paid_attempt)
        status, confirmed_on_create = sale.request("POST", "/api/finance/bills", {
            "invoice_code": "SALE-CONFIRMED-QA-1", "invoice_date": "2026-12-24",
            "customer_type": "LEAD", "customer_id": lead["data"]["id"],
            "lines": [{"description": "Học phí khóa học", "quantity": 1, "unit_price": 1250000, "discount": 0}],
            "payments": [], "due_dates": [], "confirmation_status": "CONFIRMED",
        })
        self.assertEqual(status, 400, confirmed_on_create)
        self.assertEqual(confirmed_on_create["error"]["code"], "INVOICE_CONFIRMATION_REQUIRED")
        self.assertEqual(sale.request("POST", f"/api/finance/bills/{draft['data']['id']}/confirm", {})[0], 403)
        self.assertEqual(sale.request("POST", f"/api/finance/bills/{draft['data']['id']}", {
            "invoice_code": "SALE-EDIT-QA-1", "confirmation_status": "PENDING",
        })[0], 403)

    def test_center_director_can_review_and_confirm_invoice_without_finance_write_access(self) -> None:
        status, manager = self.admin.request("POST", "/api/staff", {
            "fullname": "Invoice Director QA", "username": "invoice_director_qa",
            "email": "invoice-director-qa@example.test", "password": "InvoiceDirectorQA123",
            "branch_id": self.branch_id, "roles": ["Giám đốc trung tâm"],
        })
        self.assertEqual(status, 201, manager)
        status, bill = self.admin.request("POST", "/api/finance/bills", {
            "invoice_code": "DIRECTOR-APPROVAL-QA-1", "invoice_date": "2026-12-24",
            "customer_name": "Invoice Director QA", "total_amount": 800000, "payment_amount": 0,
        })
        self.assertEqual(status, 201, bill)
        approver = ApiClient(self.server)
        self.assertEqual(approver.request("POST", "/api/auth/login", {
            "login": "invoice_director_qa", "password": "InvoiceDirectorQA123",
        })[0], 200)
        self.assertEqual(approver.request("GET", "/api/screen-specs?route=/finance/bill/index")[0], 200)
        self.assertEqual(approver.request("GET", "/api/finance/bills")[0], 200)
        self.assertEqual(approver.request("GET", f"/api/finance/bills/{bill['data']['id']}")[0], 200)
        self.assertEqual(approver.request("POST", "/api/finance/bills", {})[0], 403)
        self.assertEqual(approver.request("POST", f"/api/finance/bills/{bill['data']['id']}", {
            "invoice_code": "DIRECTOR-EDIT-QA-1", "confirmation_status": "PENDING",
        })[0], 403)
        status, approved = approver.request("POST", f"/api/finance/bills/{bill['data']['id']}/confirm", {})
        self.assertEqual(status, 200, approved)
        self.assertEqual(approved["data"]["confirmation_status"], "CONFIRMED")
        self.assertEqual(approver.request("GET", "/api/export/finance-bills")[0], 403)

    def test_center_manager_group_cannot_approve_invoice_without_director_group(self) -> None:
        status, manager = self.admin.request("POST", "/api/staff", {
            "fullname": "Invoice Manager QA", "username": "invoice_manager_qa",
            "email": "invoice-manager-qa@example.test", "password": "InvoiceManagerQA123",
            "branch_id": self.branch_id, "roles": ["Quản lý trung tâm"],
        })
        self.assertEqual(status, 201, manager)
        status, bill = self.admin.request("POST", "/api/finance/bills", {
            "invoice_code": "MANAGER-APPROVAL-QA-1", "invoice_date": "2026-12-24",
            "customer_name": "Invoice Manager QA", "total_amount": 800000, "payment_amount": 0,
        })
        self.assertEqual(status, 201, bill)
        client = ApiClient(self.server)
        self.assertEqual(client.request("POST", "/api/auth/login", {
            "login": "invoice_manager_qa", "password": "InvoiceManagerQA123",
        })[0], 200)
        self.assertEqual(client.request("GET", "/api/screen-specs?route=/finance/bill/index")[0], 403)
        self.assertEqual(client.request("GET", "/api/finance/bills")[0], 403)
        self.assertEqual(client.request("POST", f"/api/finance/bills/{bill['data']['id']}/confirm", {})[0], 403)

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

    def test_multiple_groups_enable_each_workflow_and_revocation_updates_live_session(self) -> None:
        groups = ["Quản lý khách hàng tiềm năng", "Quản lý đào tạo", "Quản lý tài chính"]
        status, created = self.admin.request("POST", "/api/staff", {
            "fullname": "Multi Group QA", "username": "multi_group_qa",
            "email": "multi-group-qa@example.test", "password": "MultiGroupPassword123",
            "branch_id": self.branch_id, "roles": groups,
        })
        self.assertEqual(status, 201, created)

        staff = ApiClient(self.server)
        status, logged_in = staff.request("POST", "/api/auth/login", {
            "login": "multi_group_qa", "password": "MultiGroupPassword123",
        })
        self.assertEqual(status, 200, logged_in)
        status, identity = staff.request("GET", "/api/auth/me")
        self.assertEqual(status, 200, identity)
        self.assertEqual(identity["user"]["permission_groups"], groups)

        for route in ("/crm/potential/index", "/training/class", "/finance/spend/index"):
            with self.subTest(allowed_route=route):
                self.assertEqual(staff.request("GET", f"/api/screen-specs?route={route}")[0], 200)
        self.assertEqual(staff.request("GET", "/api/screen-specs?route=/center/staff")[0], 403)

        lead_status, lead = staff.request("POST", "/api/potential-customers", {
            "full_name": "Multi Group QA Lead", "branch_id": self.branch_id,
        })
        self.assertEqual(lead_status, 201, lead)
        course_id = self.admin.request("GET", "/api/courses")[1]["data"][0]["id"]
        class_status, classroom = staff.request("POST", "/api/classes", {
            "course_id": course_id, "code": "MULTI-GROUP-CLASS", "name": "Multi Group QA Class",
            "status": "OPEN", "branch_id": self.branch_id,
        })
        self.assertEqual(class_status, 201, classroom)
        spend_status, spend = staff.request("POST", "/api/finance/spends", {
            "code": "MULTI-GROUP-SPEND", "spend_date": "2026-12-24",
            "center_id": "test", "center_name": "Temporary permission QA",
            "content": "Disposable permission proof", "category": "Vận hành",
            "amount_vnd": 1, "payment_method": "cash",
        })
        self.assertEqual(spend_status, 201, spend)
        self.assertEqual(staff.request("POST", "/api/staff", {})[0], 403)

        status, finance_only = self.admin.request("POST", f"/api/staff/{created['data']['id']}", {
            "version": created["data"]["version"], "roles": ["Quản lý tài chính"],
        })
        self.assertEqual(status, 200, finance_only)
        status, refreshed_identity = staff.request("GET", "/api/auth/me")
        self.assertEqual(status, 200, refreshed_identity)
        self.assertEqual(refreshed_identity["user"]["permission_groups"], ["Quản lý tài chính"])
        self.assertEqual(staff.request("GET", "/api/screen-specs?route=/crm/potential/index")[0], 403)
        self.assertEqual(staff.request("GET", "/api/screen-specs?route=/training/class")[0], 403)
        self.assertEqual(staff.request("GET", "/api/screen-specs?route=/finance/spend/index")[0], 200)
        self.assertEqual(staff.request("POST", "/api/potential-customers", {
            "full_name": "Revoked CRM QA Lead", "branch_id": self.branch_id,
        })[0], 403)
        self.assertEqual(staff.request("POST", "/api/classes", {})[0], 403)
        self.assertEqual(staff.request("GET", "/api/finance/spends")[0], 200)

        status, profile_updated = self.admin.request("POST", f"/api/staff/{created['data']['id']}", {
            "version": finance_only["data"]["version"], "phone": "0900000001",
        })
        self.assertEqual(status, 200, profile_updated)
        self.assertEqual(profile_updated["data"]["roles"], ["Quản lý tài chính"], "profile-only edits must preserve permissions")

        status, no_groups = self.admin.request("POST", f"/api/staff/{created['data']['id']}", {
            "version": profile_updated["data"]["version"], "roles": [],
        })
        self.assertEqual(status, 200, no_groups)
        self.assertEqual(staff.request("GET", "/api/auth/me")[1]["user"]["permission_groups"], [])
        self.assertEqual(staff.request("GET", "/api/screen-specs?route=/finance/spend/index")[0], 403)
        self.assertEqual(staff.request("GET", "/api/finance/spends")[0], 403)


    def test_crm_and_followup_reads_require_the_matching_staff_group(self) -> None:
        group_sets = {
            "ungrouped": [],
            "sale": ["Nhân viên sale"],
            "training": ["Quản lý đào tạo"],
            "potential": ["Quản lý khách hàng tiềm năng"],
            "support": ["Hỗ trợ khách hàng"],
        }
        clients = {}
        for label, groups in group_sets.items():
            username = f"crm_read_{label}"
            status, payload = self.admin.request("POST", "/api/staff", {
                "fullname": f"CRM Read {label}", "username": username,
                "email": f"{username}@example.test", "password": "CRMReadPassword123",
                "branch_id": self.branch_id, "roles": groups,
            })
            self.assertEqual(status, 201, payload)
            client = ApiClient(self.server)
            self.assertEqual(client.request("POST", "/api/auth/login", {
                "login": username, "password": "CRMReadPassword123",
            })[0], 200)
            clients[label] = client

        endpoints = (
            "/api/potential-customers",
            "/api/trial-registrations",
            "/api/customer-tests",
            "/api/pending-enrollments",
            "/api/call-history",
            "/api/callcenter/history",
        )
        allowed = {
            "ungrouped": set(),
            "sale": set(endpoints),
            "training": {"/api/trial-registrations", "/api/customer-tests", "/api/pending-enrollments"},
            "potential": {"/api/potential-customers", "/api/trial-registrations", "/api/customer-tests", "/api/pending-enrollments"},
            "support": {"/api/potential-customers", "/api/call-history", "/api/callcenter/history"},
        }
        for label, client in clients.items():
            for endpoint in endpoints:
                with self.subTest(group=label, endpoint=endpoint):
                    self.assertEqual(client.request("GET", endpoint)[0], 200 if endpoint in allowed[label] else 403)

    def test_finance_group_can_create_contract_and_invoice(self) -> None:
        status, payload = self.admin.request("POST", "/api/staff", {
            "fullname": "Finance QA", "username": "finance_write_qa",
            "email": "finance-write-qa@example.test", "password": "FinanceWriteQA123",
            "branch_id": self.branch_id, "roles": ["Nhân viên sale", "Quản lý tài chính"],
        })
        self.assertEqual(status, 201, payload)
        finance = ApiClient(self.server)
        self.assertEqual(finance.request("POST", "/api/auth/login", {
            "login": "finance_write_qa", "password": "FinanceWriteQA123",
        })[0], 200)
        self.assertEqual(finance.request("GET", "/api/finance/bill-classes")[0], 200)
        status, contract = finance.request("POST", "/api/finance/contracts", {
            "contract_code": "FINANCE-GROUP-QA-1", "created_date": "2026-12-07",
        })
        self.assertEqual(status, 201, contract)
        status, bill = finance.request("POST", "/api/finance/bills", {
            "invoice_code": "FINANCE-GROUP-QA-1", "invoice_date": "2026-12-07",
            "payment_amount": 1000,
        })
        self.assertEqual(status, 201, bill)
        status, confirmed = finance.request("POST", f"/api/finance/bills/{bill['data']['id']}/confirm", {})
        self.assertEqual(status, 200, confirmed)
        self.assertEqual(confirmed["data"]["confirmation_status"], "CONFIRMED")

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
        status, payload = manager.request("POST", "/api/staff", {
            "fullname": "Director Grant QA", "username": "director_grant_qa",
            "email": "director-grant-qa@example.test", "password": "DirectorGrantQA123",
            "branch_id": self.branch_id, "roles": ["Giám đốc trung tâm"],
        })
        self.assertEqual(status, 403, payload)
        self.assertIsNone(self.server.service.db.execute(
            "SELECT id FROM users WHERE username='director_grant_qa'",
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

        # The same group can edit its own delegate. Partial updates must not
        # silently unlock an account that was explicitly locked.
        delegated = payload["data"]
        status, payload = manager.request("POST", f"/api/staff/{delegated['id']}", {
            "version": delegated["version"], "fullname": "Delegated QA Updated", "status": "Đang khóa",
        })
        self.assertEqual(status, 200, payload)
        self.assertEqual(payload["data"]["status"], "Đang khóa")
        status, payload = manager.request("POST", f"/api/staff/{delegated['id']}", {
            "version": payload["data"]["version"], "phone": "0900000000",
        })
        self.assertEqual(status, 200, payload)
        self.assertEqual(payload["data"]["status"], "Đang khóa")
        self.assertEqual(payload["data"]["phone"], "0900000000")
        self.assertEqual(manager.request("POST", f"/api/staff/{delegated['id']}", {
            "version": payload["data"]["version"], "role": "BRANCH_MANAGER",
        })[0], 403)
        self.assertEqual(manager.request("POST", f"/api/staff/{delegated['id']}", {
            "version": payload["data"]["version"], "status": "not-a-status",
        })[0], 400)

        # A center manager cannot take over Finance or BRANCH_MANAGER users.
        status, finance = self.admin.request("POST", "/api/staff", {
            "fullname": "Finance QA", "username": "finance_qa",
            "email": "finance-qa@example.test", "password": "FinanceQAPassword123",
            "branch_id": self.branch_id, "roles": ["Quản lý tài chính"],
        })
        self.assertEqual(status, 201, finance)
        status, branch_manager = self.admin.request("POST", "/api/staff", {
            "fullname": "Branch Manager QA", "username": "branch_manager_qa",
            "email": "branch-manager-qa@example.test", "password": "BranchManagerQAPassword123",
            "branch_id": self.branch_id, "roles": ["Quản lý trung tâm"], "role": "BRANCH_MANAGER",
        })
        self.assertEqual(status, 201, branch_manager)
        for target in (finance["data"], branch_manager["data"]):
            with self.subTest(target=target["username"]):
                self.assertEqual(manager.request("POST", f"/api/staff/{target['id']}", {
                    "version": target["version"], "fullname": "Escalated edit",
                })[0], 403)
                self.assertEqual(self.admin.request("GET", f"/api/staff/{target['id']}")[1]["data"]["fullname"], target["fullname"])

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
        for route in ("/report/training/tuition_class/index", "/report/training/reserve_training/index"):
            with self.subTest(route=route):
                self.assertFalse(route_allowed("STAFF", route, group))
                self.assertTrue(route_allowed("STAFF", route, ("Quản lý tài chính",)))
                self.assertFalse(route_allowed("TEACHER", route))
        self.assertTrue(route_allowed("TEACHER", "/training/attendance/departure"))
        self.assertTrue(route_allowed("STAFF", "/training/attendance/departure", ("Đào tạo không ghi danh",)))
        self.assertFalse(route_allowed("STUDENT", "/training/attendance/departure"))

    def test_teacher_navigation_does_not_offer_crm_or_sale_routes_denied_by_api(self) -> None:
        for route in (
            "/training/class", "/training/attendance", "/report/teacher/index",
        ):
            with self.subTest(route=route):
                self.assertTrue(route_allowed("TEACHER", route))
        for route in (
            "/crm/potential/index", "/crm/customer_test", "/sale/potential/index", "/sale/bill/index",
        ):
            with self.subTest(route=route):
                self.assertFalse(route_allowed("TEACHER", route))

        teacher_group = ("Giáo viên",)
        self.assertTrue(route_allowed("STAFF", "/training/class", teacher_group))
        self.assertTrue(route_allowed("STAFF", "/training/attendance", teacher_group))
        self.assertFalse(route_allowed("STAFF", "/crm/potential/index", teacher_group))

    def test_staff_teacher_group_uses_assigned_teacher_scope_and_revokes_immediately(self) -> None:
        status, staff_payload = self.admin.request("POST", "/api/staff", {
            "fullname": "Staff Teacher QA", "username": "staff_teacher_qa",
            "email": "staff-teacher-qa@example.test", "password": "StaffTeacherQA123",
            "branch_id": self.branch_id, "roles": ["Giáo viên"],
        })
        self.assertEqual(status, 201, staff_payload)
        staff_id = staff_payload["data"]["id"]
        self.assertEqual(self.server.service.db.execute(
            "SELECT role FROM users WHERE id=?", (staff_id,),
        ).fetchone()["role"], "STAFF")
        self.assertEqual(self.server.service.db.execute(
            "SELECT branch_id FROM bm_entity_scopes WHERE entity='teacher' AND entity_id=?",
            (staff_id,),
        ).fetchone()["branch_id"], self.branch_id)

        status, other_teacher = self.admin.request("POST", "/api/teachers", {
            "full_name": "Other Teacher QA", "username": "other_teacher_qa",
            "email": "other-teacher-qa@example.test", "password": "OtherTeacherQA123",
            "branch_id": self.branch_id,
        })
        self.assertEqual(status, 201, other_teacher)
        course_id = self.admin.request("GET", "/api/courses")[1]["data"][0]["id"]

        status, assigned_class = self.admin.request("POST", "/api/classes", {
            "course_id": course_id, "code": "STAFF-TEACHER-CLASS", "name": "Staff teacher assigned class",
            "status": "OPEN", "teacher_id": staff_id, "branch_id": self.branch_id,
        })
        self.assertEqual(status, 201, assigned_class)
        status, outside_class = self.admin.request("POST", "/api/classes", {
            "course_id": course_id, "code": "OTHER-TEACHER-CLASS", "name": "Other teacher class",
            "status": "OPEN", "teacher_id": other_teacher["data"]["id"], "branch_id": self.branch_id,
        })
        self.assertEqual(status, 201, outside_class)

        assigned_student = self.admin.request("POST", "/api/students", {
            "student_code": "STAFF-TEACHER-STUDENT", "full_name": "Assigned QA Student",
            "email": "assigned-qa-student@example.test", "phone": "0900000101", "branch_id": self.branch_id,
        })[1]["data"]
        outside_student = self.admin.request("POST", "/api/students", {
            "student_code": "OTHER-TEACHER-STUDENT", "full_name": "Other QA Student",
            "email": "other-qa-student@example.test", "phone": "0900000102", "branch_id": self.branch_id,
        })[1]["data"]
        self.assertEqual(self.admin.request("POST", f"/api/classes/{assigned_class['data']['id']}/enrollments", {
            "student_id": assigned_student["id"],
        })[0], 201)
        self.assertEqual(self.admin.request("POST", f"/api/classes/{outside_class['data']['id']}/enrollments", {
            "student_id": outside_student["id"],
        })[0], 201)

        other_branch = self.admin.request("POST", "/api/branch-manager/branches", {
            "code": "STAFF-TEACHER-OTHER", "name": "Staff teacher other branch",
        })[1]["data"]["id"]
        status, rejected_class = self.admin.request("POST", "/api/classes", {
            "course_id": course_id, "code": "WRONG-BRANCH-STAFF-TEACHER", "name": "Must not persist",
            "status": "OPEN", "teacher_id": staff_id, "branch_id": other_branch,
        })
        self.assertEqual(status, 404, rejected_class)
        self.assertIsNone(self.server.service.db.execute(
            "SELECT 1 FROM classes WHERE code='WRONG-BRANCH-STAFF-TEACHER'",
        ).fetchone(), "wrong-branch staff-teacher assignment must not leave a partial class")

        teacher = ApiClient(self.server)
        status, login = teacher.request("POST", "/api/auth/login", {
            "login": "staff_teacher_qa", "password": "StaffTeacherQA123",
        })
        self.assertEqual(status, 200, login)
        self.assertEqual(login["user"]["role"], "STAFF", "the capability must not alter the persisted account role")
        self.assertEqual(login["user"]["permission_groups"], ["Giáo viên"])
        self.assertEqual(teacher.request("GET", "/api/auth/me")[1]["user"]["permission_groups"], ["Giáo viên"])
        self.assertEqual(teacher.request("GET", "/api/screen-specs?route=/training/class")[0], 200)
        self.assertEqual(teacher.request("GET", "/api/screen-specs?route=/crm/potential/index")[0], 403)
        status, notifications = teacher.request("GET", "/api/notifications?tab=" + quote("Hóa đơn"))
        self.assertEqual(status, 200, notifications)
        self.assertEqual(notifications["data"]["items"], [],
                         "teacher-capable staff must not receive center-wide invoice notifications")

        assigned_class_id = assigned_class["data"]["id"]
        outside_class_id = outside_class["data"]["id"]
        class_rows = teacher.request("GET", "/api/classes")[1]["data"]
        self.assertEqual([row["id"] for row in class_rows], [assigned_class_id])
        student_rows = teacher.request("GET", "/api/students")[1]["data"]
        self.assertEqual([row["id"] for row in student_rows], [assigned_student["id"]])
        roster = teacher.request("GET", f"/api/classes/{assigned_class_id}/students?status=ENROLLED")[1]["data"]["rows"]
        self.assertEqual([row["student_id"] for row in roster], [assigned_student["id"]])
        self.assertNotIn("parent_name", roster[0])
        self.assertEqual(teacher.request("GET", f"/api/classes/{outside_class_id}/students")[0], 403)
        self.assertEqual(teacher.request("GET", f"/api/students/{outside_student['id']}")[0], 404)
        self.assertEqual(teacher.request("GET", "/api/finance/bills")[0], 403)
        self.assertEqual(teacher.request("GET", "/api/staff")[0], 403)
        self.assertEqual(teacher.request("GET", "/api/teachers")[0], 403)
        attendance = teacher.request("POST", "/api/attendance", {
            "class_id": assigned_class_id, "student_id": assigned_student["id"],
            "session_date": "2026-12-29", "status": "PRESENT",
        })
        self.assertEqual(attendance[0], 200, attendance[1])
        self.assertEqual(teacher.request("POST", "/api/attendance", {
            "class_id": outside_class_id, "student_id": outside_student["id"],
            "session_date": "2026-12-29", "status": "PRESENT",
        })[0], 403)

        current = self.admin.request("GET", f"/api/staff/{staff_id}")[1]["data"]
        status, revoked = self.admin.request("POST", f"/api/staff/{staff_id}", {
            "version": current["version"], "roles": [],
        })
        self.assertEqual(status, 200, revoked)
        self.assertEqual(teacher.request("GET", "/api/auth/me")[1]["user"]["permission_groups"], [])
        self.assertEqual(teacher.request(
            "GET", f"/api/classes/{assigned_class_id}/students?status=ENROLLED",
        )[0], 403, "revoking the teacher group must remove assigned-roster access")
        self.assertEqual(teacher.request("POST", "/api/attendance", {
            "class_id": assigned_class_id, "student_id": assigned_student["id"],
            "session_date": "2026-12-29", "status": "ABSENT",
        })[0], 403, "revoking the teacher group must remove attendance writes")
        self.assertEqual(self.server.service.db.execute(
            "SELECT COUNT(*) FROM bm_entity_scopes WHERE entity='teacher' AND entity_id=?",
            (staff_id,),
        ).fetchone()[0], 0, "revoking the teacher group must remove its teacher scope")

    def test_teacher_multi_group_keeps_finance_separate_from_assigned_training_scope(self) -> None:
        status, payload = self.admin.request("POST", "/api/staff", {
            "fullname": "Teacher Finance QA", "username": "teacher_finance_qa",
            "email": "teacher-finance-qa@example.test", "password": "TeacherFinanceQA123",
            "branch_id": self.branch_id, "roles": ["Giáo viên", "Quản lý tài chính"],
        })
        self.assertEqual(status, 201, payload)
        account = ApiClient(self.server)
        self.assertEqual(account.request("POST", "/api/auth/login", {
            "login": "teacher_finance_qa", "password": "TeacherFinanceQA123",
        })[0], 200)
        self.assertEqual(account.request("GET", "/api/finance/bills")[0], 200)
        self.assertEqual(account.request("GET", "/api/classes")[1]["data"], [],
                         "finance permission must not widen the teacher's assigned-class scope")
        self.assertEqual(account.request("GET", "/api/screen-specs?route=/finance/bill/index")[0], 200)

    def test_teacher_plus_sale_keeps_sales_student_read_without_widening_classes(self) -> None:
        status, payload = self.admin.request("POST", "/api/staff", {
            "fullname": "Teacher Sale QA", "username": "teacher_sale_qa",
            "email": "teacher-sale-qa@example.test", "password": "TeacherSaleQA123",
            "branch_id": self.branch_id, "roles": ["Giáo viên", "Nhân viên sale"],
        })
        self.assertEqual(status, 201, payload)

        other_branch = self.admin.request("POST", "/api/branch-manager/branches", {
            "code": "TEACHER-SALE-OTHER", "name": "Teacher Sale Other Branch",
        })[1]["data"]["id"]
        first_student = self.admin.request("POST", "/api/students", {
            "student_code": "TEACHER-SALE-STUDENT-A", "full_name": "Teacher Sale Student A",
            "email": "teacher-sale-a@example.test", "branch_id": self.branch_id,
        })[1]["data"]
        second_student = self.admin.request("POST", "/api/students", {
            "student_code": "TEACHER-SALE-STUDENT-B", "full_name": "Teacher Sale Student B",
            "email": "teacher-sale-b@example.test", "branch_id": other_branch,
        })[1]["data"]

        account = ApiClient(self.server)
        self.assertEqual(account.request("POST", "/api/auth/login", {
            "login": "teacher_sale_qa", "password": "TeacherSaleQA123",
        })[0], 200)
        student_ids = {row["id"] for row in account.request("GET", "/api/students")[1]["data"]}
        self.assertTrue({first_student["id"], second_student["id"]}.issubset(student_ids),
                        "the explicitly granted Sale student read must remain tenant-wide")
        self.assertEqual(account.request("GET", "/api/classes")[1]["data"], [],
                         "Sale read permission must not widen teacher class assignment scope")

    def test_generated_absence_is_teacher_scoped_and_training_writes_require_training_group(self) -> None:
        course_id = self.admin.request("GET", "/api/courses")[1]["data"][0]["id"]

        def create_teacher(full_name: str, username: str) -> int:
            status, payload = self.admin.request("POST", "/api/teachers", {
                "full_name": full_name, "username": username,
                "email": f"{username}@example.test", "password": "TeacherScopeQA123",
                "branch_id": self.branch_id,
            })
            self.assertEqual(status, 201, payload)
            return payload["data"]["id"]

        def create_class(teacher_id: int, suffix: str) -> int:
            status, payload = self.admin.request("POST", "/api/classes", {
                "course_id": course_id, "code": f"ABSENCE-{suffix}", "name": f"Absence class {suffix}",
                "status": "OPEN", "teacher_id": teacher_id, "branch_id": self.branch_id,
            })
            self.assertEqual(status, 201, payload)
            return payload["data"]["id"]

        def create_enrolled_student(class_id: int, suffix: str) -> dict:
            status, payload = self.admin.request("POST", "/api/students", {
                "student_code": f"ABSENCE-{suffix}", "full_name": f"Absence student {suffix}",
                "email": f"absence-{suffix.lower()}@example.test", "phone": f"09000002{suffix[-1]}",
                "branch_id": self.branch_id,
            })
            self.assertEqual(status, 201, payload)
            student = payload["data"]
            status, enrollment = self.admin.request("POST", f"/api/classes/{class_id}/enrollments", {
                "student_id": student["id"],
            })
            self.assertEqual(status, 201, enrollment)
            return student

        def create_absence(student_id: int, class_id: int, reason: str) -> dict:
            status, payload = self.admin.request("POST", "/api/generated/screens", {
                "route": "/training/absent-v2",
                "data": {
                    "student_id": student_id, "class_id": class_id,
                    "from_date": "2026-12-28", "to_date": "2026-12-29", "reason": reason,
                },
            })
            self.assertEqual(status, 201, payload)
            return payload["data"]

        first_teacher_id = create_teacher("Absence Teacher A", "absence_teacher_a")
        second_teacher_id = create_teacher("Absence Teacher B", "absence_teacher_b")
        unassigned_teacher_id = create_teacher("Absence Teacher C", "absence_teacher_c")

        status, staff_payload = self.admin.request("POST", "/api/staff", {
            "fullname": "Teacher Sale Absence QA", "username": "teacher_sale_absence_qa",
            "email": "teacher-sale-absence@example.test", "password": "TeacherSaleAbsence123",
            "branch_id": self.branch_id, "roles": ["Giáo viên", "Nhân viên sale"],
        })
        self.assertEqual(status, 201, staff_payload)
        staff_teacher_id = staff_payload["data"]["id"]

        first_class_id = create_class(first_teacher_id, "A")
        second_class_id = create_class(second_teacher_id, "B")
        staff_class_id = create_class(staff_teacher_id, "STAFF")
        first_student = create_enrolled_student(first_class_id, "A1")
        second_student = create_enrolled_student(second_class_id, "B2")
        staff_student = create_enrolled_student(staff_class_id, "S3")

        first_absence = create_absence(first_student["id"], first_class_id, "First teacher test request")
        second_absence = create_absence(second_student["id"], second_class_id, "Second teacher test request")
        staff_absence = create_absence(staff_student["id"], staff_class_id, "Staff teacher test request")

        malformed_id = self.server.service.db.execute(
            "INSERT INTO generated_screen_records(route,data_json,created_by) VALUES(?,?,?)",
            ("/training/absent-v2", json.dumps({
                "student_name": "Legacy unrelated student", "class_name": "Legacy unrelated class",
                "reason": "Legacy record without stable relationship IDs",
            }), self.admin.request("GET", "/api/auth/me")[1]["user"]["id"]),
        ).lastrowid
        self.server.service.db.commit()

        def login(username: str, password: str = "TeacherScopeQA123") -> ApiClient:
            client = ApiClient(self.server)
            status, payload = client.request("POST", "/api/auth/login", {
                "login": username, "password": password,
            })
            self.assertEqual(status, 200, payload)
            return client

        first_teacher = login("absence_teacher_a")
        second_teacher = login("absence_teacher_b")
        unassigned_teacher = login("absence_teacher_c")
        staff_teacher = login("teacher_sale_absence_qa", "TeacherSaleAbsence123")

        def visible_ids(client: ApiClient) -> set[int]:
            status, payload = client.request("GET", "/api/generated/screens?route=%2Ftraining%2Fabsent-v2")
            self.assertEqual(status, 200, payload)
            return {row["id"] for row in payload["data"]["records"]}

        self.assertEqual(visible_ids(first_teacher), {first_absence["id"]})
        self.assertEqual(visible_ids(second_teacher), {second_absence["id"]})
        self.assertEqual(visible_ids(unassigned_teacher), set())
        self.assertEqual(visible_ids(staff_teacher), {staff_absence["id"]})
        self.assertNotIn(malformed_id, visible_ids(first_teacher),
                         "legacy rows without stable class/student IDs must fail closed for teachers")

        status, listed = self.admin.request("GET", "/api/generated/screens?route=%2Ftraining%2Fabsent-v2&q=Absence%20student%20A1")
        self.assertEqual(status, 200, listed)
        row = next(item for item in listed["data"]["records"] if item["id"] == first_absence["id"])
        self.assertEqual(row["display_data"]["student_name"], first_student["full_name"])
        self.assertEqual(row["display_data"]["class_name"], "Absence class A")
        self.assertEqual(row["display_data"]["status"], "Chưa phê duyệt")
        self.assertIn("28/12/2026 - 29/12/2026", row["display_data"]["session_name"])

        status, updated_absence = self.admin.request("POST", f"/api/generated/screens/{first_absence['id']}", {
            "route": "/training/absent-v2", "version": first_absence["version"],
            "data": {
                "student_id": first_student["id"], "class_id": first_class_id,
                "from_date": "2026-12-28", "to_date": "2026-12-30", "reason": "Updated QA reason",
            },
        })
        self.assertEqual(status, 200, updated_absence)
        self.assertEqual(updated_absence["data"]["data"]["status"], "Chưa phê duyệt")
        self.assertEqual(updated_absence["data"]["data"]["reason"], "Updated QA reason")
        forged_update = self.admin.request("POST", f"/api/generated/screens/{first_absence['id']}", {
            "route": "/training/absent-v2", "version": updated_absence["data"]["version"],
            "data": {"trang_thai": "Đồng ý"},
        })
        self.assertEqual(forged_update[0], 400, forged_update[1])

        invalid_relation = self.admin.request("POST", "/api/generated/screens", {
            "route": "/training/absent-v2", "data": {
                "student_id": first_student["id"], "class_id": second_class_id,
                "from_date": "2026-12-28", "to_date": "2026-12-29", "reason": "Invalid class pair",
            },
        })
        self.assertEqual(invalid_relation[0], 400, invalid_relation[1])
        reversed_dates = self.admin.request("POST", "/api/generated/screens", {
            "route": "/training/absent-v2", "data": {
                "student_id": first_student["id"], "class_id": first_class_id,
                "from_date": "2026-12-30", "to_date": "2026-12-29", "reason": "Invalid period",
            },
        })
        self.assertEqual(reversed_dates[0], 400, reversed_dates[1])
        forged_approval = self.admin.request("POST", "/api/generated/screens", {
            "route": "/training/absent-v2", "data": {
                "student_id": first_student["id"], "class_id": first_class_id,
                "from_date": "2026-12-28", "to_date": "2026-12-29", "trang_thai": "Đồng ý",
            },
        })
        self.assertEqual(forged_approval[0], 400, forged_approval[1])

        status, announcement = self.admin.request("POST", "/api/generated/screens", {
            "route": "/training/announcement", "data": {
                "title": "Training write boundary QA", "branch_id": self.branch_id,
                "range": "Toàn trung tâm",
            },
        })
        self.assertEqual(status, 201, announcement)
        create_denied = staff_teacher.request("POST", "/api/generated/screens", {
            "route": "/training/announcement", "data": {"title": "Must be denied"},
        })
        self.assertEqual(create_denied[0], 403, create_denied[1])
        update_denied = staff_teacher.request("POST", f"/api/generated/screens/{announcement['data']['id']}", {
            "route": "/training/announcement", "version": announcement["data"]["version"],
            "data": {"title": "Must remain unchanged"},
        })
        self.assertEqual(update_denied[0], 403, update_denied[1])
        delete_denied = staff_teacher.request(
            "DELETE", f"/api/generated/screens/{announcement['data']['id']}?route=%2Ftraining%2Fannouncement"
            f"&version={announcement['data']['version']}",
        )
        self.assertEqual(delete_denied[0], 403, delete_denied[1])
        self.assertEqual(self.admin.request(
            "GET", "/api/generated/screens?route=%2Ftraining%2Fannouncement&q=Training%20write%20boundary%20QA",
        )[1]["data"]["total"], 1)

        status, manager_payload = self.admin.request("POST", "/api/staff", {
            "fullname": "Training Manager Absence QA", "username": "training_manager_absence_qa",
            "email": "training-manager-absence@example.test", "password": "TrainingManagerAbsence123",
            "branch_id": self.branch_id, "roles": ["Quản lý đào tạo"],
        })
        self.assertEqual(status, 201, manager_payload)
        manager = login("training_manager_absence_qa", "TrainingManagerAbsence123")
        manager_create = manager.request("POST", "/api/generated/screens", {
            "route": "/training/announcement", "data": {
                "title": "Training manager allowed", "branch_id": self.branch_id,
                "range": "Toàn trung tâm",
            },
        })
        self.assertEqual(manager_create[0], 201, manager_create[1])

        current_staff = self.admin.request("GET", f"/api/staff/{staff_payload['data']['id']}")[1]["data"]
        status, changed_groups = self.admin.request("POST", f"/api/staff/{staff_payload['data']['id']}", {
            "version": current_staff["version"], "roles": ["Giáo viên"],
        })
        self.assertEqual(status, 200, changed_groups)
        self.assertEqual(visible_ids(staff_teacher), {staff_absence["id"]},
                         "staff with only the teacher group must read the assigned-class absence screen")


if __name__ == "__main__":
    unittest.main()
