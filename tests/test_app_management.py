"""Registration management on a disposable production-style database."""
from __future__ import annotations

import os
import tempfile
import threading
import unittest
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
                updated = service.save_app_registration(admin, {"status": "ACTIVE", "fee_status": "PAID", "version": created["version"]}, created["id"])
                self.assertEqual((updated["status"], updated["fee_status"]), ("ACTIVE", "PAID"))
                with self.assertRaises(AppError) as stale:
                    service.save_app_registration(admin, {"status": "INACTIVE", "version": created["version"]}, created["id"])
                self.assertEqual(stale.exception.code, "CONFLICT")
            finally:
                service.close()
            service = CenterEduService(database, production=True)
            try:
                admin = service.user_by_login("admin")
                self.assertEqual(service.app_registrations(admin)[0]["fee_status"], "PAID")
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
