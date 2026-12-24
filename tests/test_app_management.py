"""Registration management on a disposable production-style database."""
from __future__ import annotations

import os
import tempfile
import threading
import unittest
from datetime import date, timedelta
from pathlib import Path
from unittest.mock import patch

from app import AppError, CenterEduService, create_server, password_hash
from modules.permissions import route_allowed
from test_app import ApiClient


class AppManagementTests(unittest.TestCase):
    def test_registration_lifecycle_and_restart(self) -> None:
        with tempfile.TemporaryDirectory(prefix="center-edu-app-registration-") as root:
            database = Path(root) / "production.sqlite3"
            with patch.dict(os.environ, {"CENTER_EDU_ADMIN_PASSWORD": "test-only-password"}):
                service = CenterEduService(database, production=True)
            try:
                admin = service.user_by_login("admin")
                service.db.execute(
                    "INSERT INTO students(student_code,full_name,email,phone) VALUES(?,?,?,?)",
                    ("APP-001", "Học viên thử", "student@example.test", "0900000000"),
                )
                service.db.commit()
                student_id = service.db.execute("SELECT id FROM students WHERE student_code='APP-001'").fetchone()[0]
                draft = {"student_id": student_id, "start_date": "2026-12-03", "end_date": "2027-12-03", "fee_amount": 500000, "fee_due_date": "2026-12-15"}
                created = service.save_app_registration(admin, draft)
                self.assertEqual((created["status"], created["fee_status"]), ("INACTIVE", "PENDING"))
                self.assertEqual(service.app_registrations(admin)[0]["full_name"], "Học viên thử")
                with self.assertRaises(AppError) as duplicate:
                    service.save_app_registration(admin, draft)
                self.assertEqual(duplicate.exception.code, "DUPLICATE_REGISTRATION")
                with self.assertRaises(AppError) as invalid:
                    service.save_app_registration(admin, {**draft, "end_date": "2026-01-01"})
                self.assertEqual(invalid.exception.status, 400)
                with self.assertRaises(AppError) as manual_fee:
                    service.save_app_registration(admin, {"fee_status": "PAID", "version": created["version"]}, created["id"])
                self.assertEqual(manual_fee.exception.code, "APP_FEE_STATUS_SYNCED")
                updated = service.save_app_registration(admin, {"status": "ACTIVE", "version": created["version"]}, created["id"])
                invoice_link = service.create_app_fee_invoice(admin, created["id"], {"version": updated["version"]})
                self.assertEqual(invoice_link["invoice"]["subject"], "Phí sử dụng app")
                self.assertEqual(invoice_link["invoice"]["total_amount"], 500000)
                self.assertEqual(invoice_link["registration"]["invoice_code"], invoice_link["invoice"]["invoice_code"])
                self.assertEqual(invoice_link["registration"]["fee_status"], "PENDING")
                first_payment = {
                    "invoice_code": invoice_link["invoice"]["invoice_code"],
                    "confirmation_status": "PENDING",
                    "version": invoice_link["invoice"]["version"],
                    "customer_type": "STUDENT",
                    "customer_id": student_id,
                    "lines": [{"description": "Phí đăng ký sử dụng ứng dụng", "quantity": 1, "unit_price": 500000}],
                    "payments": [{"method": "bank_transfer", "amount": 200000}],
                    "due_dates": [{"due_date": "2026-12-15", "amount": 300000}],
                }
                unconfirmed_payment = service.update_finance_bill(admin, invoice_link["invoice"]["id"], first_payment)
                unconfirmed_registration = service.app_registrations(admin)[0]
                self.assertEqual((unconfirmed_registration["fee_status"], unconfirmed_registration["fee_remaining"]), ("PENDING", 500000))
                first_payment["confirmation_status"] = "PENDING"
                first_payment["version"] = unconfirmed_payment["version"]
                paid_part = service.confirm_finance_bill(admin, invoice_link["invoice"]["id"])
                partial_registration = service.app_registrations(admin)[0]
                self.assertEqual((partial_registration["fee_status"], partial_registration["fee_remaining"]), ("PARTIAL", 300000))
                first_payment["confirmation_status"] = "CONFIRMED"
                paid_full = service.update_finance_bill(admin, invoice_link["invoice"]["id"], {
                    **first_payment,
                    "version": paid_part["version"],
                    "payments": [{"method": "bank_transfer", "amount": 200000}, {"method": "cash", "amount": 300000}],
                    "due_dates": [],
                })
                self.assertEqual(service.app_registrations(admin)[0]["fee_status"], "PAID")
                with self.assertRaises(AppError) as immutable_fee:
                    service.save_app_registration(admin, {"fee_amount": 600000, "version": invoice_link["registration"]["version"]}, created["id"])
                self.assertEqual(immutable_fee.exception.code, "APP_INVOICE_LINKED")
                with self.assertRaises(AppError) as stale:
                    service.save_app_registration(admin, {"status": "INACTIVE", "version": created["version"]}, created["id"])
                self.assertEqual(stale.exception.code, "CONFLICT")
            finally:
                service.close()
            service = CenterEduService(database, production=True)
            try:
                admin = service.user_by_login("admin")
                self.assertEqual(service.app_registrations(admin)[0]["fee_status"], "PAID")
                with self.assertRaises(AppError) as linked_delete:
                    service.delete_app_registration(admin, updated["id"], paid_full["version"])
                self.assertEqual(linked_delete.exception.code, "APP_INVOICE_LINKED")
                service.db.execute(
                    "INSERT INTO students(student_code,full_name,email) VALUES(?,?,?)",
                    ("APP-002", "Học viên chưa liên kết", "unlinked@example.test"),
                )
                service.db.commit()
                unlinked_student_id = service.db.execute("SELECT id FROM students WHERE student_code='APP-002'").fetchone()[0]
                unlinked = service.save_app_registration(admin, {**draft, "student_id": unlinked_student_id})
                removed = service.delete_app_registration(admin, unlinked["id"], unlinked["version"])
                self.assertTrue(removed["deleted"])
                self.assertEqual(len(service.app_registrations(admin)), 1)
                self.assertEqual(service.db.execute("SELECT COUNT(*) FROM students").fetchone()[0], 2)
                legacy = service.save_app_registration(admin, {**draft, "student_id": unlinked_student_id})
                service.db.execute("UPDATE app_registrations SET fee_status='PAID' WHERE id=?", (legacy["id"],))
                service.db.commit()
                legacy = service.app_registration_detail(admin, legacy["id"])
                self.assertEqual((legacy["fee_tracking_status"], legacy["fee_remaining"]), ("LEGACY", None))
                with self.assertRaises(AppError) as duplicate_charge:
                    service.create_app_fee_invoice(admin, legacy["id"], {"version": legacy["version"]})
                self.assertEqual(duplicate_charge.exception.code, "APP_FEE_RECONCILIATION_REQUIRED")
                with self.assertRaises(AppError) as legacy_delete:
                    service.delete_app_registration(admin, legacy["id"], legacy["version"])
                self.assertEqual(legacy_delete.exception.code, "APP_FEE_RECONCILIATION_REQUIRED")
            finally:
                service.close()

    def test_route_is_visible_only_to_authorized_staff_groups(self) -> None:
        self.assertTrue(route_allowed("ADMIN", "/center/app-management"))
        self.assertTrue(route_allowed("STAFF", "/center/app-management", ("Quản lý đào tạo",)))
        self.assertTrue(route_allowed("STAFF", "/center/app-management", ("Quản lý trung tâm",)))
        self.assertFalse(route_allowed("STAFF", "/center/app-management", ("Nhân viên sale",)))
        self.assertFalse(route_allowed("BRANCH_MANAGER", "/center/app-management"))

    def test_branch_filter_and_student_branch_validation(self) -> None:
        with tempfile.TemporaryDirectory(prefix="center-edu-app-branch-") as root:
            with patch.dict(os.environ, {"CENTER_EDU_ADMIN_PASSWORD": "test-only-password"}):
                service = CenterEduService(
                    Path(root) / "production.sqlite3", production=True,
                    production_initial_branch_code="APP", production_initial_branch_name="Chi nhánh app",
                )
            try:
                admin = service.user_by_login("admin")
                branch_id = service.branch_scope(admin)["branches"][0]["id"]
                student = service.add_student(admin, {
                    "student_code": "APP-BRANCH-001", "full_name": "Học viên chi nhánh",
                    "email": "branch@example.test", "branch_id": branch_id,
                })
                payload = {"student_id": student["id"], "branch_id": branch_id, "start_date": "2026-12-03", "end_date": "2027-12-03"}
                service.save_app_registration(admin, payload)
                self.assertEqual(len(service.app_registrations(admin, branch_id)), 1)
                with self.assertRaises(AppError) as denied:
                    service.app_registrations(admin, 999999)
                self.assertEqual(denied.exception.status, 403)
                with self.assertRaises(AppError) as invalid_scope:
                    service.save_app_registration(admin, {**payload, "branch_id": 999999})
                self.assertEqual(invalid_scope.exception.status, 403)
            finally:
                service.close()

    def test_app_invoice_creation_requires_finance_and_app_management_groups(self) -> None:
        with tempfile.TemporaryDirectory(prefix="center-edu-app-invoice-permissions-") as root:
            with patch.dict(os.environ, {"CENTER_EDU_ADMIN_PASSWORD": "test-only-password"}):
                service = CenterEduService(Path(root) / "production.sqlite3", production=True)
            try:
                admin = service.user_by_login("admin")
                service.db.execute(
                    "INSERT INTO students(student_code,full_name,email) VALUES(?,?,?)",
                    ("APP-PERM-001", "Học viên phí app", "app-perm@example.test"),
                )
                for username, permissions in (
                    ("app_training_only", '["Quản lý đào tạo"]'),
                    ("app_center_sale", '["Quản lý trung tâm","Nhân viên sale"]'),
                    ("app_training_finance", '["Quản lý đào tạo","Quản lý tài chính"]'),
                ):
                    service.db.execute(
                        "INSERT INTO users(username,email,full_name,password_hash,role,permissions_json) VALUES(?,?,?,?,?,?)",
                        (username, f"{username}@example.test", username, password_hash("staff-only-password"), "STAFF", permissions),
                    )
                service.db.commit()
                student_id = service.db.execute("SELECT id FROM students WHERE student_code='APP-PERM-001'").fetchone()[0]
                registration = service.save_app_registration(admin, {
                    "student_id": student_id, "start_date": "2026-12-01", "end_date": "2027-12-01", "fee_amount": 450000,
                })
                training_only = service.user_by_login("app_training_only")
                with self.assertRaises(AppError) as no_finance:
                    service.create_app_fee_invoice(training_only, registration["id"], {"version": registration["version"]})
                self.assertEqual(no_finance.exception.status, 403)
                center_sale = service.user_by_login("app_center_sale")
                self.assertTrue(route_allowed("STAFF", "/sale/bill/index", ("Quản lý trung tâm", "Nhân viên sale")))
                with self.assertRaises(AppError) as sale_write:
                    service.create_app_fee_invoice(center_sale, registration["id"], {"version": registration["version"]})
                self.assertEqual(sale_write.exception.status, 403)
                training_finance = service.user_by_login("app_training_finance")
                linked = service.create_app_fee_invoice(training_finance, registration["id"], {"version": registration["version"]})
                self.assertEqual(linked["invoice"]["total_amount"], 450000)
            finally:
                service.close()

    def test_http_crud_requires_login_and_preserves_student(self) -> None:
        with tempfile.TemporaryDirectory(prefix="center-edu-app-http-") as root:
            with patch.dict(os.environ, {"CENTER_EDU_ADMIN_PASSWORD": "test-only-password"}):
                server = create_server(Path(root) / "production.sqlite3", "127.0.0.1", 0, production=True)
            worker = threading.Thread(target=server.serve_forever, daemon=True)
            worker.start()
            try:
                client = ApiClient(server)
                self.assertEqual(client.request("GET", "/api/app-registrations")[0], 401)
                self.assertEqual(client.request("POST", "/api/auth/login", {"login": "admin", "password": "test-only-password"})[0], 200)
                server.service.db.execute(
                    "INSERT INTO students(student_code,full_name,email) VALUES(?,?,?)",
                    ("APP-HTTP-001", "HTTP thử", "http@example.test"),
                )
                for username, role, permissions in (
                    ("app_teacher", "TEACHER", "[]"),
                    ("app_sale", "STAFF", '["Nhân viên sale"]'),
                ):
                    server.service.db.execute(
                        "INSERT INTO users(username,email,full_name,password_hash,role,permissions_json) VALUES(?,?,?,?,?,?)",
                        (username, f"{username}@example.test", username, password_hash("test-only-password"), role, permissions),
                    )
                server.service.db.commit()
                student_id = server.service.db.execute("SELECT id FROM students WHERE student_code='APP-HTTP-001'").fetchone()[0]
                status, response = client.request("POST", "/api/app-registrations", {
                    "student_id": student_id, "start_date": "2026-12-03", "end_date": "2027-12-03", "fee_amount": 300000,
                })
                self.assertEqual(status, 201, response)
                record = response["data"]
                for username in ("app_teacher", "app_sale"):
                    restricted = ApiClient(server)
                    self.assertEqual(restricted.request("POST", "/api/auth/login", {"login": username, "password": "test-only-password"})[0], 200)
                    self.assertEqual(restricted.request("GET", "/api/app-registrations")[0], 403)
                    self.assertEqual(restricted.request("POST", "/api/app-registrations", {
                        "student_id": student_id, "start_date": "2026-12-03", "end_date": "2027-12-03",
                    })[0], 403)
                self.assertEqual(client.request("GET", "/api/app-registrations")[1]["data"][0]["id"], record["id"])
                status, linked = client.request("POST", f"/api/app-registrations/{record['id']}/invoice", {
                    "version": record["version"],
                })
                self.assertEqual(status, 201, linked)
                self.assertEqual(linked["data"]["invoice"]["total_amount"], 300000)
                self.assertEqual(linked["data"]["registration"]["fee_status"], "PENDING")
                self.assertEqual(client.request("GET", "/api/finance/bills")[1]["data"][0]["id"], linked["data"]["invoice"]["id"])
                registration = linked["data"]["registration"]
                status, cannot_delete = client.request("DELETE", f"/api/app-registrations/{record['id']}?version={registration['version']}")
                self.assertEqual((status, cannot_delete["error"]["code"]), (409, "APP_INVOICE_LINKED"))
                self.assertEqual(client.request("GET", "/api/app-registrations")[1]["data"][0]["invoice_code"], linked["data"]["invoice"]["invoice_code"])
                self.assertEqual(client.request("GET", f"/api/students/{student_id}")[0], 200)
            finally:
                server.shutdown()
                server.server_close()
                server.service.close()

    def test_app_status_and_term_gate_student_login_and_existing_sessions(self) -> None:
        with tempfile.TemporaryDirectory(prefix="center-edu-app-access-") as root:
            with patch.dict(os.environ, {"CENTER_EDU_ADMIN_PASSWORD": "test-only-password"}):
                server = create_server(Path(root) / "production.sqlite3", "127.0.0.1", 0, production=True)
            worker = threading.Thread(target=server.serve_forever, daemon=True)
            worker.start()
            try:
                admin = ApiClient(server)
                self.assertEqual(admin.request("POST", "/api/auth/login", {"login": "admin", "password": "test-only-password"})[0], 200)
                cursor = server.service.db.execute(
                    "INSERT INTO users(username,email,full_name,password_hash,role) VALUES(?,?,?,?,?)",
                    ("app_student", "app_student@example.test", "Học viên app", password_hash("student-only-password"), "STUDENT"),
                )
                user_id = int(cursor.lastrowid)
                server.service.db.execute(
                    "INSERT INTO students(user_id,student_code,full_name,email) VALUES(?,?,?,?)",
                    (user_id, "APP-ACCESS-001", "Học viên app", "app_student@example.test"),
                )
                server.service.db.commit()
                student_id = server.service.db.execute("SELECT id FROM students WHERE user_id=?", (user_id,)).fetchone()[0]
                today = date.today()
                registration = server.service.save_app_registration(server.service.user_by_login("admin"), {
                    "student_id": student_id,
                    "start_date": today.isoformat(),
                    "end_date": (today + timedelta(days=30)).isoformat(),
                    "status": "ACTIVE",
                })

                student = ApiClient(server)
                self.assertEqual(student.request("POST", "/api/auth/login", {
                    "login": "app_student", "password": "student-only-password",
                })[0], 200)
                status, response = admin.request("POST", f"/api/app-registrations/{registration['id']}", {
                    "version": registration["version"], "status": "INACTIVE",
                })
                self.assertEqual(status, 200, response)
                status, locked = student.request("GET", "/api/auth/me")
                self.assertEqual((status, locked.get("authenticated")), (200, False), locked)
                self.assertEqual(student.request("GET", "/api/students")[0], 401, "revoked app sessions must not retain API access")
                self.assertEqual(student.request("POST", "/api/auth/logout")[0], 200)
                status, locked_login = ApiClient(server).request("POST", "/api/auth/login", {
                    "login": "app_student", "password": "student-only-password",
                })
                self.assertEqual((status, locked_login["error"]["code"]), (403, "APP_ACCESS_LOCKED"))

                active = server.service.save_app_registration(server.service.user_by_login("admin"), {
                    "version": response["data"]["version"], "status": "ACTIVE",
                    "start_date": (today - timedelta(days=1)).isoformat(),
                    "end_date": (today - timedelta(days=1)).isoformat(),
                }, registration["id"])
                status, expired = ApiClient(server).request("POST", "/api/auth/login", {
                    "login": "app_student", "password": "student-only-password",
                })
                self.assertEqual((status, expired["error"]["code"]), (403, "APP_ACCESS_EXPIRED"))
                self.assertEqual(active["status"], "ACTIVE")
                removed = server.service.delete_app_registration(
                    server.service.user_by_login("admin"), registration["id"], active["version"]
                )
                self.assertTrue(removed["deleted"])
                status, deleted = ApiClient(server).request("POST", "/api/auth/login", {
                    "login": "app_student", "password": "student-only-password",
                })
                self.assertEqual((status, deleted["error"]["code"]), (403, "APP_ACCESS_LOCKED"))
            finally:
                server.shutdown()
                server.server_close()
                server.service.close()
