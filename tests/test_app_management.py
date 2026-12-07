"""Registration management on a disposable production-style database."""
from __future__ import annotations

import os
import json
import sqlite3
import tempfile
import threading
import unittest
from pathlib import Path
from unittest.mock import patch

from app import AppError, CenterEduService, connect, create_server, password_hash
from modules.permissions import route_allowed
from test_app import ApiClient


class AppManagementTests(unittest.TestCase):
    def test_app_fee_invoice_is_linked_and_payment_balance_stays_in_sync(self) -> None:
        with tempfile.TemporaryDirectory(prefix="center-edu-app-fee-invoice-") as root:
            with patch.dict(os.environ, {"CENTER_EDU_ADMIN_PASSWORD": "test-only-password"}):
                service = CenterEduService(Path(root) / "production.sqlite3", production=True)
            try:
                admin = service.user_by_login("admin")
                service.db.execute(
                    "INSERT INTO students(student_code,full_name,email) VALUES(?,?,?)",
                    ("APP-FEE-001", "Học viên app phí", "app-fee@example.test"),
                )
                service.db.commit()
                student_id = int(service.db.execute(
                    "SELECT id FROM students WHERE student_code='APP-FEE-001'",
                ).fetchone()[0])
                registration = service.save_app_registration(admin, {
                    "student_id": student_id,
                    "start_date": "2026-01-01",
                    "end_date": "2027-12-31",
                    "fee_amount": 500000,
                    "fee_due_date": "2026-12-31",
                })
                invoice = service.create_app_registration_invoice(admin, registration["id"])
                self.assertEqual(invoice["subject"], "Phí đăng ký app")
                self.assertEqual(invoice["customer_id"], student_id)
                self.assertEqual(invoice["total_amount"], 500000)
                self.assertEqual(invoice["payment_amount"], 0)
                self.assertEqual(invoice["lines"][0]["description"], "Phí đăng ký app")
                self.assertEqual(invoice["due_dates"][0]["amount"], 500000)
                self.assertEqual(service.create_app_registration_invoice(admin, registration["id"])["id"], invoice["id"])
                self.assertEqual(service.db.execute(
                    "SELECT COUNT(*) FROM app_registrations WHERE fee_invoice_id=?",
                    (invoice["id"],),
                ).fetchone()[0], 1)

                linked = service.app_registration_detail(admin, registration["id"])
                self.assertEqual((linked["fee_invoice_id"], linked["fee_invoice_code"]), (invoice["id"], invoice["invoice_code"]))
                self.assertEqual((linked["fee_amount"], linked["fee_status"], linked["fee_invoice_outstanding"]), (500000, "PENDING", 500000))

                manual_edit = service.save_app_registration(admin, {
                    "version": linked["version"], "fee_amount": 1, "fee_status": "PAID",
                    "fee_due_date": "2027-01-01",
                }, registration["id"])
                self.assertEqual((manual_edit["fee_amount"], manual_edit["fee_status"], manual_edit["fee_due_date"]), (500000, "PENDING", "2026-12-31"))

                base_update = {
                    "version": invoice["version"],
                    "invoice_code": invoice["invoice_code"],
                    "confirmation_status": invoice["confirmation_status"],
                    "customer_type": "STUDENT",
                    "customer_id": student_id,
                    "lines": [{"description": "Phí đăng ký app", "quantity": 1, "unit_price": 500000, "discount": 0}],
                    "payments": [{"method": "bank_transfer", "amount": 200000}],
                    "due_dates": [{"due_date": "2026-12-31", "amount": 300000, "note": "Còn lại"}],
                }
                partial = service.update_finance_bill(admin, invoice["id"], base_update)
                linked = service.app_registration_detail(admin, registration["id"])
                self.assertEqual((linked["fee_status"], linked["fee_amount"], linked["fee_invoice_outstanding"]), ("PARTIAL", 500000, 300000))
                paid = service.update_finance_bill(admin, invoice["id"], {
                    **base_update, "version": partial["version"], "payments": [{"method": "bank_transfer", "amount": 500000}], "due_dates": [],
                })
                linked = service.app_registration_detail(admin, registration["id"])
                self.assertEqual((linked["fee_status"], linked["fee_invoice_outstanding"]), ("PAID", 0))

                service.db.execute(
                    "INSERT INTO students(student_code,full_name,email) VALUES(?,?,?)",
                    ("APP-FEE-002", "Học viên khác", "app-fee-2@example.test"),
                )
                service.db.commit()
                other_student_id = int(service.db.execute(
                    "SELECT id FROM students WHERE student_code='APP-FEE-002'",
                ).fetchone()[0])
                with self.assertRaises(AppError) as transfer:
                    service.update_finance_bill(admin, invoice["id"], {
                        **base_update, "version": paid["version"], "customer_id": other_student_id,
                        "payments": [{"method": "bank_transfer", "amount": 500000}], "due_dates": [],
                    })
                self.assertEqual(transfer.exception.code, "LINKED_APP_INVOICE")
            finally:
                service.close()

    def test_app_registration_invoice_requires_management_and_finance_groups(self) -> None:
        with tempfile.TemporaryDirectory(prefix="center-edu-app-fee-permissions-") as root:
            with patch.dict(os.environ, {"CENTER_EDU_ADMIN_PASSWORD": "test-only-password"}):
                server = create_server(Path(root) / "production.sqlite3", "127.0.0.1", 0, production=True)
            worker = threading.Thread(target=server.serve_forever, daemon=True)
            worker.start()
            try:
                admin = ApiClient(server)
                self.assertEqual(admin.request("POST", "/api/auth/login", {"login": "admin", "password": "test-only-password"})[0], 200)
                server.service.db.execute(
                    "INSERT INTO students(student_code,full_name,email) VALUES(?,?,?)",
                    ("APP-GROUP-001", "Học viên nhóm", "app-group@example.test"),
                )
                student_id = int(server.service.db.execute(
                    "SELECT id FROM students WHERE student_code='APP-GROUP-001'",
                ).fetchone()[0])
                for username, groups in (
                    ("app_manager_only", ["Quản lý đào tạo"]),
                    ("app_finance_only", ["Quản lý tài chính"]),
                    ("app_manager_finance", ["Quản lý đào tạo", "Quản lý tài chính"]),
                ):
                    server.service.db.execute(
                        "INSERT INTO users(username,email,full_name,password_hash,role,permissions_json) VALUES(?,?,?,?,?,?)",
                        (username, f"{username}@example.test", username, password_hash("AppGroupPassword123"), "STAFF", json.dumps(groups)),
                    )
                server.service.db.commit()
                manager = ApiClient(server)
                self.assertEqual(manager.request("POST", "/api/auth/login", {"login": "app_manager_only", "password": "AppGroupPassword123"})[0], 200)
                status, manager_record = manager.request("POST", "/api/app-registrations", {
                    "student_id": student_id, "start_date": "2026-01-01", "end_date": "2027-12-31", "fee_amount": 90000,
                })
                self.assertEqual(status, 201, manager_record)
                status, forged_status = manager.request("POST", f"/api/app-registrations/{manager_record['data']['id']}", {
                    "version": manager_record["data"]["version"], "fee_status": "PAID",
                })
                self.assertEqual(status, 409, forged_status)
                self.assertEqual(forged_status["error"]["code"], "APP_FEE_INVOICE_REQUIRED")
                self.assertEqual(manager.request("POST", f"/api/app-registrations/{manager_record['data']['id']}/invoice", {})[0], 403)

                finance = ApiClient(server)
                self.assertEqual(finance.request("POST", "/api/auth/login", {"login": "app_finance_only", "password": "AppGroupPassword123"})[0], 200)
                self.assertEqual(finance.request("POST", "/api/app-registrations", {
                    "student_id": student_id, "start_date": "2026-01-01", "end_date": "2027-12-31",
                })[0], 403)

                combined = ApiClient(server)
                self.assertEqual(combined.request("POST", "/api/auth/login", {"login": "app_manager_finance", "password": "AppGroupPassword123"})[0], 200)
                status, record = combined.request("POST", "/api/app-registrations", {
                    "student_id": student_id, "start_date": "2026-01-01", "end_date": "2027-12-31", "fee_amount": 90000,
                })
                self.assertEqual(status, 409, record)
                server.service.db.execute("UPDATE app_registrations SET deleted_at=CURRENT_TIMESTAMP WHERE id=?", (manager_record["data"]["id"],))
                server.service.db.commit()
                status, record = combined.request("POST", "/api/app-registrations", {
                    "student_id": student_id, "start_date": "2026-01-01", "end_date": "2027-12-31", "fee_amount": 90000,
                })
                self.assertEqual(status, 201, record)
                status, invoice = combined.request("POST", f"/api/app-registrations/{record['data']['id']}/invoice", {})
                self.assertEqual(status, 201, invoice)
                self.assertEqual(invoice["data"]["total_amount"], 90000)
            finally:
                server.shutdown()
                server.server_close()
                server.service.close()
                worker.join(timeout=2)

    def test_student_app_lock_blocks_login_and_existing_session(self) -> None:
        with tempfile.TemporaryDirectory(prefix="center-edu-app-lock-") as root:
            with patch.dict(os.environ, {"CENTER_EDU_ADMIN_PASSWORD": "test-only-password"}):
                server = create_server(Path(root) / "production.sqlite3", "127.0.0.1", 0, production=True)
            worker = threading.Thread(target=server.serve_forever, daemon=True)
            worker.start()
            try:
                service = server.service
                service.db.execute(
                    "INSERT INTO users(username,email,full_name,password_hash,role) VALUES(?,?,?,?,?)",
                    ("app_student", "app-student@example.test", "Học viên app", password_hash("StudentAppPassword123"), "STUDENT"),
                )
                user_id = int(service.db.execute("SELECT id FROM users WHERE username='app_student'").fetchone()[0])
                service.db.execute(
                    "INSERT INTO students(user_id,student_code,full_name,email) VALUES(?,?,?,?)",
                    (user_id, "APP-LOCK-001", "Học viên app", "app-student@example.test"),
                )
                student_id = int(service.db.execute("SELECT id FROM students WHERE student_code='APP-LOCK-001'").fetchone()[0])
                service.db.commit()
                admin = service.user_by_login("admin")
                registration = service.save_app_registration(admin, {
                    "student_id": student_id, "start_date": "2026-01-01", "end_date": "2027-12-31", "status": "INACTIVE",
                })
                student = ApiClient(server)
                status, denied = student.request("POST", "/api/auth/login", {"login": "app_student", "password": "StudentAppPassword123"})
                self.assertEqual(status, 403)
                self.assertEqual(denied["error"]["code"], "APP_ACCESS_UNAVAILABLE")
                registration = service.save_app_registration(admin, {"status": "ACTIVE", "version": registration["version"]}, registration["id"])
                self.assertEqual(student.request("POST", "/api/auth/login", {"login": "app_student", "password": "StudentAppPassword123"})[0], 200)
                registration = service.save_app_registration(admin, {"status": "INACTIVE", "version": registration["version"]}, registration["id"])
                self.assertFalse(student.request("GET", "/api/auth/me")[1]["authenticated"])
                self.assertEqual(student.request("POST", "/api/auth/login", {"login": "app_student", "password": "StudentAppPassword123"})[0], 403)
                service.delete_app_registration(admin, registration["id"], registration["version"])
                self.assertEqual(student.request("POST", "/api/auth/login", {"login": "app_student", "password": "StudentAppPassword123"})[0], 403)
            finally:
                server.shutdown()
                server.server_close()
                server.service.close()
                worker.join(timeout=2)

    def test_adds_fee_invoice_reference_to_existing_app_registration_table(self) -> None:
        with tempfile.TemporaryDirectory(prefix="center-edu-app-migration-") as root:
            database = Path(root) / "old.sqlite3"
            old = sqlite3.connect(database)
            old.execute("""CREATE TABLE app_registrations (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE RESTRICT,
                start_date TEXT NOT NULL, end_date TEXT NOT NULL,
                status TEXT NOT NULL DEFAULT 'INACTIVE' CHECK (status IN ('ACTIVE','INACTIVE')),
                fee_status TEXT NOT NULL DEFAULT 'PENDING' CHECK (fee_status IN ('PENDING','PARTIAL','PAID')),
                fee_amount INTEGER NOT NULL DEFAULT 0 CHECK (fee_amount >= 0), fee_due_date TEXT,
                note TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
                updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, deleted_at TEXT,
                version INTEGER NOT NULL DEFAULT 1
            )""")
            old.commit()
            old.close()
            db = connect(database)
            try:
                columns = {row[1] for row in db.execute("PRAGMA table_info(app_registrations)")}
                self.assertIn("fee_invoice_id", columns)
                self.assertTrue(any(row[1] == "app_registrations_fee_invoice_idx" for row in db.execute("PRAGMA index_list(app_registrations)")))
            finally:
                db.close()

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
                draft = {"student_id": student_id, "start_date": "2026-12-03", "end_date": "2027-12-03", "fee_amount": 500000}
                created = service.save_app_registration(admin, draft)
                self.assertEqual((created["status"], created["fee_status"]), ("INACTIVE", "PENDING"))
                self.assertEqual(service.app_registrations(admin)[0]["full_name"], "Học viên thử")
                with self.assertRaises(AppError) as duplicate:
                    service.save_app_registration(admin, draft)
                self.assertEqual(duplicate.exception.code, "DUPLICATE_REGISTRATION")
                with self.assertRaises(AppError) as invalid:
                    service.save_app_registration(admin, {**draft, "end_date": "2026-01-01"})
                self.assertEqual(invalid.exception.status, 400)
                with self.assertRaises(AppError) as unlinked_paid:
                    service.save_app_registration(admin, {"status": "ACTIVE", "fee_status": "PAID", "version": created["version"]}, created["id"])
                self.assertEqual(unlinked_paid.exception.code, "APP_FEE_INVOICE_REQUIRED")
                updated = service.save_app_registration(admin, {"status": "ACTIVE", "version": created["version"]}, created["id"])
                self.assertEqual((updated["status"], updated["fee_status"]), ("ACTIVE", "PENDING"))
                with self.assertRaises(AppError) as stale:
                    service.save_app_registration(admin, {"status": "INACTIVE", "version": created["version"]}, created["id"])
                self.assertEqual(stale.exception.code, "CONFLICT")
            finally:
                service.close()
            service = CenterEduService(database, production=True)
            try:
                admin = service.user_by_login("admin")
                self.assertEqual(service.app_registrations(admin)[0]["fee_status"], "PENDING")
                removed = service.delete_app_registration(admin, updated["id"], updated["version"])
                self.assertTrue(removed["deleted"])
                self.assertEqual(service.app_registrations(admin), [])
                self.assertEqual(service.db.execute("SELECT COUNT(*) FROM students").fetchone()[0], 1)
                self.assertEqual(service.save_app_registration(admin, draft)["student_id"], student_id)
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
                    "student_id": student_id, "start_date": "2026-12-03", "end_date": "2027-12-03",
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
                status, response = client.request("POST", f"/api/app-registrations/{record['id']}", {
                    "version": record["version"], "status": "ACTIVE",
                })
                self.assertEqual(status, 200, response)
                record = response["data"]
                self.assertEqual(client.request("DELETE", f"/api/app-registrations/{record['id']}?version=1")[0], 409)
                self.assertEqual(client.request("DELETE", f"/api/app-registrations/{record['id']}?version={record['version']}")[0], 200)
                self.assertEqual(client.request("GET", "/api/app-registrations")[1]["data"], [])
                self.assertEqual(client.request("GET", f"/api/students/{student_id}")[0], 200)
            finally:
                server.shutdown()
                server.server_close()
                server.service.close()
