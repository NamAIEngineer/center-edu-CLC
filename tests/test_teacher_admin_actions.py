"""Admin-only teacher password and center changes use persisted user/branch data."""
from __future__ import annotations

import os
import tempfile
import threading
import unittest
from pathlib import Path
from unittest.mock import patch

from app import create_server
from test_app import ApiClient


class TeacherAdminActionsTests(unittest.TestCase):
    def setUp(self) -> None:
        self.tmp = tempfile.TemporaryDirectory(prefix="center-edu-teacher-actions-")
        self.env = patch.dict(os.environ, {"CENTER_EDU_ADMIN_PASSWORD": "test-teacher-actions-admin"})
        self.env.start()
        self.server = create_server(Path(self.tmp.name) / "production.sqlite3", "127.0.0.1", 0, production=True)
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        self.thread.start()
        self.admin = ApiClient(self.server)
        self.assertEqual(self.admin.request("POST", "/api/auth/login", {"login": "admin", "password": "test-teacher-actions-admin"})[0], 200)

    def tearDown(self) -> None:
        self.server.shutdown()
        self.server.server_close()
        self.server.service.close()
        self.env.stop()
        self.tmp.cleanup()

    def test_teacher_avatar_upload_and_detail_scope(self) -> None:
        branch = self.admin.request("POST", "/api/branch-manager/branches", {
            "code": "TEACH-AVATAR", "name": "Avatar Center",
        })[1]["data"]
        png = ("data:image/png;base64,"
               "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/6S8AAAAASUVORK5CYII=")
        status, created = self.admin.request("POST", "/api/teachers", {
            "full_name": "Avatar Teacher", "username": "avatar_teacher", "email": "avatar-teacher@example.test",
            "password": "avatar-teacher-password", "branch_id": branch["id"], "avatar_data": png,
        })
        self.assertEqual(status, 201, created)
        teacher = created["data"]
        status, detail = self.admin.request("GET", f"/api/teachers/{teacher['id']}")
        self.assertEqual(status, 200, detail)
        self.assertEqual(detail["data"]["avatar_data"], png)
        self.assertNotIn("password_hash", detail["data"])
        status, updated = self.admin.request("POST", f"/api/teachers/{teacher['id']}", {
            "full_name": "Avatar Teacher", "email": "avatar-teacher@example.test",
            "avatar_data": "", "version": detail["data"]["version"], "full_body": True,
        })
        self.assertEqual(status, 200, updated)
        self.assertEqual(self.admin.request("GET", f"/api/teachers/{teacher['id']}")[1]["data"]["avatar_data"], "")
        status, error = self.admin.request("POST", f"/api/teachers/{teacher['id']}", {
            "avatar_data": png.replace("image/png", "image/jpeg"), "version": updated["data"]["version"],
        })
        self.assertEqual(status, 400, error)
        self.assertEqual(error["error"]["code"], "VALIDATION_ERROR")
        teacher_client = ApiClient(self.server)
        self.assertEqual(teacher_client.request("POST", "/api/auth/login", {
            "login": "avatar_teacher", "password": "avatar-teacher-password",
        })[0], 200)
        self.assertEqual(teacher_client.request("GET", f"/api/teachers/{teacher['id']}")[0], 403)

    def test_create_teacher_persists_demo_catalog_fields_and_inactive_status(self) -> None:
        branch = self.admin.request("POST", "/api/branch-manager/branches", {
            "code": "TEACH-CATALOG", "name": "Catalog Center",
        })[1]["data"]
        body = {
            "full_name": "Catalog Teacher", "username": "catalog_teacher", "email": "catalog-teacher@example.test",
            "password": "catalog-teacher-password", "branch_id": branch["id"],
            "nationality": "Vietnamese", "permissions": ["Teacher"],
            "department": "Teacher", "position": "Quản lý đào tạo", "active": "0",
        }
        status, response = self.admin.request("POST", "/api/teachers", body)
        self.assertEqual(status, 201, response)
        teacher = response["data"]
        self.assertEqual((teacher["nationality"], teacher["permissions"], teacher["department"], teacher["position"], teacher["active"]),
                         ("Vietnamese", ["Teacher"], "Teacher", "Quản lý đào tạo", 0))
        self.assertEqual(self.admin.request("POST", "/api/teachers", {**body, "username": "catalog_bad", "email": "catalog-bad@example.test", "active": "unknown"})[0], 400)

    def test_staff_teacher_is_identified_as_staff_and_keeps_staff_account_owner(self) -> None:
        branch = self.admin.request("POST", "/api/branch-manager/branches", {
            "code": "TEACH-STAFF-ROW", "name": "Staff Teacher Center",
        })[1]["data"]
        status, created = self.admin.request("POST", "/api/staff", {
            "fullname": "Staff Teacher Row", "username": "staff_teacher_row",
            "email": "staff-teacher-row@example.test", "password": "staff-teacher-row-password",
            "branch_id": branch["id"], "roles": ["Giáo viên"],
        })
        self.assertEqual(status, 201, created)
        staff_teacher = created["data"]
        self.assertEqual(staff_teacher["role"], "STAFF")

        status, teacher_rows = self.admin.request("GET", "/api/teachers")
        self.assertEqual(status, 200, teacher_rows)
        listed = next(row for row in teacher_rows["data"] if row["id"] == staff_teacher["id"])
        self.assertEqual(listed["account_role"], "STAFF")
        self.assertEqual(listed["permissions"], ["Giáo viên"])
        self.assertEqual(self.admin.request("GET", f"/api/teachers/{staff_teacher['id']}")[0], 404,
                         "staff-teacher account details stay owned by the staff API")
        status, staff_detail = self.admin.request("GET", f"/api/staff/{staff_teacher['id']}")
        self.assertEqual(status, 200, staff_detail)
        self.assertEqual(staff_detail["data"]["roles"], ["Giáo viên"])

    def test_move_and_password_reset_require_admin_and_invalidate_old_sessions(self) -> None:
        branch_a = self.admin.request("POST", "/api/branch-manager/branches", {"code": "TEACH-A", "name": "Center A"})[1]["data"]
        branch_b = self.admin.request("POST", "/api/branch-manager/branches", {"code": "TEACH-B", "name": "Center B"})[1]["data"]
        status, created = self.admin.request("POST", "/api/teachers", {
            "full_name": "Teacher Audit", "username": "teacher_audit", "email": "teacher-audit@example.test",
            "password": "old-teacher-password", "branch_id": branch_a["id"],
        })
        self.assertEqual(status, 201, created)
        teacher = created["data"]
        self.assertEqual(teacher["branch_id"], branch_a["id"])
        teacher_client = ApiClient(self.server)
        self.assertEqual(teacher_client.request("POST", "/api/auth/login", {"login": "teacher_audit", "password": "old-teacher-password"})[0], 200)
        self.assertEqual(teacher_client.request("POST", f"/api/teachers/{teacher['id']}/password", {"new_password": "attempted"})[0], 403)
        staff_status, _ = self.admin.request("POST", "/api/staff", {
            "fullname": "Staff Audit", "username": "staff_audit", "email": "staff-audit@example.test",
            "password": "staff-audit-password", "branch_id": branch_a["id"],
        })
        self.assertEqual(staff_status, 201)
        staff_client = ApiClient(self.server)
        self.assertEqual(staff_client.request("POST", "/api/auth/login", {"login": "staff_audit", "password": "staff-audit-password"})[0], 200)
        self.assertEqual(staff_client.request("POST", f"/api/teachers/{teacher['id']}/password", {"new_password": "attempted"})[0], 403)
        self.assertEqual(staff_client.request("POST", f"/api/teachers/{teacher['id']}", {
            "branch_id": branch_b["id"], "version": teacher["version"],
        })[0], 403)

        status, moved = self.admin.request("POST", f"/api/teachers/{teacher['id']}", {
            "branch_id": branch_b["id"], "department": "Academic", "position": "Teacher",
            "version": teacher["version"], "full_body": True,
        })
        self.assertEqual(status, 200, moved)
        self.assertEqual((moved["data"]["branch_id"], moved["data"]["department"], moved["data"]["position"]),
                         (branch_b["id"], "Academic", "Teacher"))
        self.assertEqual(self.admin.request("GET", f"/api/teachers?branch_id={branch_a['id']}")[1]["data"], [])
        self.assertEqual(len(self.admin.request("GET", f"/api/teachers?branch_id={branch_b['id']}")[1]["data"]), 1)

        reset_path = f"/api/teachers/{teacher['id']}/password"
        self.assertEqual(self.admin.request("POST", reset_path, {"new_password": "short", "version": moved["data"]["version"]})[0], 400)
        self.assertEqual(self.admin.request("POST", reset_path, {"new_password": "new-teacher-password", "version": teacher["version"]})[0], 409)
        self.assertEqual(self.admin.request("POST", reset_path, {"new_password": "new-teacher-password", "version": moved["data"]["version"]})[0], 200)
        self.assertEqual(teacher_client.request("GET", "/api/timetable")[0], 401)
        old_login = ApiClient(self.server)
        self.assertEqual(old_login.request("POST", "/api/auth/login", {"login": "teacher_audit", "password": "old-teacher-password"})[0], 401)
        new_login = ApiClient(self.server)
        self.assertEqual(new_login.request("POST", "/api/auth/login", {"login": "teacher_audit", "password": "new-teacher-password"})[0], 200)

    def test_lock_requires_removing_related_classes_first(self) -> None:
        branch = self.admin.request("POST", "/api/branch-manager/branches", {"code": "TEACH-LOCK", "name": "Center lock"})[1]["data"]
        teacher = self.admin.request("POST", "/api/teachers", {
            "full_name": "Teacher Lock", "username": "teacher_lock", "email": "teacher-lock@example.test",
            "password": "teacher-lock-password", "branch_id": branch["id"],
        })[1]["data"]
        course = self.admin.request("POST", "/api/courses", {
            "code": "TEACH-LOCK-COURSE", "name": "Lock Course",
            "daily_evaluation": "Teacher lock evaluation",
        })[1]["data"]
        klass = self.admin.request("POST", "/api/classes", {
            "course_id": course["id"], "code": "TEACH-LOCK-CLASS", "teacher_id": teacher["id"],
            "status": "OPEN", "branch_id": branch["id"],
        })[1]["data"]
        status, blocked = self.admin.request("POST", f"/api/teachers/{teacher['id']}", {"active": False, "version": teacher["version"]})
        self.assertEqual((status, blocked["error"]["code"]), (409, "TEACHER_HAS_CLASSES"))
        self.assertEqual(self.admin.request("POST", f"/api/classes/{klass['id']}", {"teacher_id": ""})[0], 200)
        status, locked = self.admin.request("POST", f"/api/teachers/{teacher['id']}", {"active": False, "version": teacher["version"]})
        self.assertEqual(status, 200, locked)
        self.assertEqual(locked["data"]["active"], 0)


if __name__ == "__main__":
    unittest.main()
