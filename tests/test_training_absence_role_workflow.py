"""Training absence display and role scoping on a disposable SQLite server."""
from __future__ import annotations

import os
import shutil
import subprocess
import tempfile
import threading
import unittest
from pathlib import Path
from unittest.mock import patch

from app import create_server, password_hash
from test_app import ApiClient, TEST_PASSWORD


class TrainingAbsenceRoleWorkflowTests(unittest.TestCase):
    def setUp(self) -> None:
        self.tmp = tempfile.TemporaryDirectory(prefix="center-edu-training-absence-")
        self.env = patch.dict(os.environ, {"CENTER_EDU_ADMIN_PASSWORD": TEST_PASSWORD})
        self.env.start()
        self.server = create_server(Path(self.tmp.name) / "training-absence.sqlite3", "127.0.0.1", 0)
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        self.thread.start()
        self.admin = ApiClient(self.server)
        self.assertEqual(self.admin.request("POST", "/api/auth/login", {
            "login": "admin", "password": TEST_PASSWORD,
        })[0], 200)
        branch = self.admin.request("POST", "/api/branch-manager/branches", {
            "code": "ABSENCE-BROWSER-BRANCH", "name": "Absence Browser Branch",
        })
        self.assertEqual(branch[0], 201, branch)
        branch_id = branch[1]["data"]["id"]
        self.branch_id = branch_id
        course_id = self.admin.request("GET", "/api/courses")[1]["data"][0]["id"]

        staff = self.admin.request("POST", "/api/staff", {
            "fullname": "Absence Browser Sale Teacher", "username": "absence_browser_teacher_sale",
            "email": "absence-browser-teacher-sale@example.test", "password": TEST_PASSWORD,
            "branch_id": branch_id, "roles": ["Giáo viên", "Nhân viên sale"],
        })
        self.assertEqual(staff[0], 201, staff)
        staff_id = staff[1]["data"]["id"]
        manager = self.admin.request("POST", "/api/staff", {
            "fullname": "Absence Browser Training Manager", "username": "absence_browser_training_manager",
            "email": "absence-browser-training-manager@example.test", "password": TEST_PASSWORD,
            "branch_id": branch_id, "roles": ["Quản lý đào tạo"],
        })
        self.assertEqual(manager[0], 201, manager)
        other_teacher = self.admin.request("POST", "/api/teachers", {
            "full_name": "Absence Browser Other Teacher", "username": "absence_browser_other_teacher",
            "email": "absence-browser-other-teacher@example.test", "password": TEST_PASSWORD,
            "branch_id": branch_id,
        })
        self.assertEqual(other_teacher[0], 201, other_teacher)

        self.assigned_class = "Absence Browser Assigned Class"
        self.other_class = "Absence Browser Other Class"
        self.assigned_class_code = "ABSENCE-BROWSER-STAFF"
        classes = []
        for code, name, teacher_id in (
            ("ABSENCE-BROWSER-STAFF", self.assigned_class, staff_id),
            ("ABSENCE-BROWSER-OTHER", self.other_class, other_teacher[1]["data"]["id"]),
        ):
            result = self.admin.request("POST", "/api/classes", {
                "course_id": course_id, "code": code, "name": name,
                "status": "OPEN", "teacher_id": teacher_id, "branch_id": branch_id,
            })
            self.assertEqual(result[0], 201, result)
            classes.append(result[1]["data"]["id"])

        self.assigned_student = "Absence Browser Assigned Student"
        self.other_student = "Absence Browser Other Student"
        for index, (name, code, class_id) in enumerate((
            (self.assigned_student, "ABSENCE-BROWSER-STUDENT-A", classes[0]),
            (self.other_student, "ABSENCE-BROWSER-STUDENT-B", classes[1]),
        ), start=1):
            student = self.admin.request("POST", "/api/students", {
                "student_code": code, "full_name": name,
                "email": f"absence-browser-student-{index}@example.test", "phone": f"09000003{index}1",
                "branch_id": branch_id,
            })
            self.assertEqual(student[0], 201, student)
            enrollment = self.admin.request("POST", f"/api/classes/{class_id}/enrollments", {
                "student_id": student[1]["data"]["id"],
            })
            self.assertEqual(enrollment[0], 201, enrollment)
            absence = self.admin.request("POST", "/api/generated/screens", {
                "route": "/training/absent-v2", "data": {
                    "student_id": student[1]["data"]["id"], "class_id": class_id,
                    "from_date": "2026-12-28", "to_date": "2026-12-29", "reason": f"Browser fixture {index}",
                },
            })
            self.assertEqual(absence[0], 201, absence)

    def tearDown(self) -> None:
        self.server.shutdown()
        self.server.server_close()
        self.server.service.close()
        self.env.stop()
        self.tmp.cleanup()

    @unittest.skipUnless(shutil.which("node"), "Node.js is needed for the training browser flow")
    def test_browser_absence_display_create_and_teacher_scope(self) -> None:
        script = Path(__file__).parent / "browser" / "training-absence-role-workflow.mjs"
        capture_dir = Path(os.environ.get(
            "CENTER_EDU_VISUAL_CAPTURE_DIR",
            Path(__file__).parent.parent / "docs" / "qa" / "whole-app-recheck-20261227" / "screenshots" / "training-absence-role-20261228",
        ))
        capture_dir.mkdir(parents=True, exist_ok=True)
        env = os.environ.copy()
        env.update({
            "CENTER_EDU_TEST_BASE": f"http://127.0.0.1:{self.server.server_port}",
            "CENTER_EDU_TEST_PASSWORD": TEST_PASSWORD,
            "CENTER_EDU_TEST_TEACHER_LOGIN": "absence_browser_teacher_sale",
            "CENTER_EDU_TEST_TEACHER_PASSWORD": TEST_PASSWORD,
            "CENTER_EDU_TEST_MANAGER_LOGIN": "absence_browser_training_manager",
            "CENTER_EDU_TEST_MANAGER_PASSWORD": TEST_PASSWORD,
            "CENTER_EDU_TEST_ASSIGNED_STUDENT": self.assigned_student,
            "CENTER_EDU_TEST_ASSIGNED_CLASS": self.assigned_class,
            "CENTER_EDU_TEST_ASSIGNED_CLASS_OPTION": self.assigned_class_code,
            "CENTER_EDU_TEST_OTHER_STUDENT": self.other_student,
            "CENTER_EDU_VISUAL_CAPTURE_DIR": str(capture_dir),
        })
        result = subprocess.run(
            [shutil.which("node"), str(script)], cwd=Path(__file__).parent.parent,
            env=env, text=True, capture_output=True, timeout=120,
        )
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        self.assertIn("PASS", result.stdout)
        for name in (
            "admin-absence-list-linked-labels.png", "admin-absence-create-form.png",
            "admin-absence-after-save.png", "sale-teacher-mobile-scoped-list.png",
        ):
            self.assertTrue(capture_dir.joinpath(name).is_file(), name)

    def test_fractional_student_and_class_ids_are_rejected_without_writes(self) -> None:
        status, listed = self.admin.request("GET", "/api/generated/screens?route=%2Ftraining%2Fabsent-v2")
        self.assertEqual(status, 200, listed)
        existing = next(
            row for row in listed["data"]["records"]
            if row["data"].get("reason") == "Browser fixture 1"
        )
        existing_data = dict(existing["data"])
        stored_fields = ("student_id", "class_id", "from_date", "to_date", "reason")
        base_data = {field: existing_data[field] for field in stored_fields}
        before_ids = {row["id"] for row in listed["data"]["records"]}

        for field in ("student_id", "class_id"):
            invalid_data = dict(base_data)
            invalid_data[field] = float(invalid_data[field]) + 0.5
            status, rejected = self.admin.request("POST", "/api/generated/screens", {
                "route": "/training/absent-v2", "data": {**invalid_data, "reason": f"Fractional {field} create regression"},
            })
            self.assertEqual(status, 400, (field, rejected))
            self.assertEqual(rejected["error"]["code"], "VALIDATION_ERROR")
            status, after_create = self.admin.request("GET", "/api/generated/screens?route=%2Ftraining%2Fabsent-v2")
            self.assertEqual(status, 200, after_create)
            self.assertEqual({row["id"] for row in after_create["data"]["records"]}, before_ids)

            status, rejected_update = self.admin.request("POST", f"/api/generated/screens/{existing['id']}", {
                "route": "/training/absent-v2", "version": existing["version"], "data": invalid_data,
            })
            self.assertEqual(status, 400, (field, rejected_update))
            self.assertEqual(rejected_update["error"]["code"], "VALIDATION_ERROR")
            status, after_update = self.admin.request("GET", "/api/generated/screens?route=%2Ftraining%2Fabsent-v2")
            self.assertEqual(status, 200, after_update)
            unchanged = next(row for row in after_update["data"]["records"] if row["id"] == existing["id"])
            self.assertEqual(unchanged["version"], existing["version"], field)
            self.assertEqual(unchanged["data"], existing_data, field)

    def test_absence_actions_are_authorized_audited_and_student_scoped(self) -> None:
        students = self.admin.request("GET", "/api/students")[1]["data"]
        first_student = next(item for item in students if item["student_code"] == "ABSENCE-BROWSER-STUDENT-A")
        second_student = next(item for item in students if item["student_code"] == "ABSENCE-BROWSER-STUDENT-B")
        classes = self.admin.request("GET", "/api/classes")[1]["data"]
        class_ids = {item["code"]: item["id"] for item in classes}

        # Link one of the already-enrolled synthetic students to a disposable
        # STUDENT login so the GET policy can be verified over HTTP.
        db = self.server.service.db
        user_id = db.execute(
            "INSERT INTO users(username,email,full_name,password_hash,role) VALUES(?,?,?,?,?)",
            ("absence_student_scope_qa", "absence-student-scope@example.test", "Absence Student Scope QA", password_hash(TEST_PASSWORD), "STUDENT"),
        ).lastrowid
        db.execute("UPDATE students SET user_id=? WHERE id=?", (user_id, first_student["id"]))
        db.commit()

        def create_absence(student_id: int, class_id: int, reason: str) -> dict:
            status, payload = self.admin.request("POST", "/api/generated/screens", {
                "route": "/training/absent-v2", "data": {
                    "student_id": student_id, "class_id": class_id,
                    "from_date": "2026-12-29", "to_date": "2026-12-29", "reason": reason,
                },
            })
            self.assertEqual(status, 201, payload)
            return payload["data"]

        first_absence = create_absence(first_student["id"], class_ids["ABSENCE-BROWSER-STAFF"], "Own request")
        other_absence = create_absence(second_student["id"], class_ids["ABSENCE-BROWSER-OTHER"], "Other request")
        student = ApiClient(self.server)
        self.assertEqual(student.request("POST", "/api/auth/login", {
            "login": "absence_student_scope_qa", "password": TEST_PASSWORD,
        })[0], 200)
        status, own_records = student.request("GET", "/api/generated/screens?route=%2Ftraining%2Fabsent-v2")
        self.assertEqual(status, 200, own_records)
        own_rows = own_records["data"]["records"]
        self.assertIn(first_absence["id"], {item["id"] for item in own_rows})
        self.assertNotIn(other_absence["id"], {item["id"] for item in own_rows})
        self.assertTrue(all(item["data"].get("student_id") == first_student["id"] for item in own_rows))

        manager_status, manager_payload = self.admin.request("POST", "/api/staff", {
            "fullname": "Absence Training Manager QA", "username": "absence_training_manager_qa",
            "email": "absence-training-manager@example.test", "password": TEST_PASSWORD,
            "branch_id": self.branch_id, "roles": ["Quản lý đào tạo"],
        })
        self.assertEqual(manager_status, 201, manager_payload)
        manager = ApiClient(self.server)
        self.assertEqual(manager.request("POST", "/api/auth/login", {
            "login": "absence_training_manager_qa", "password": TEST_PASSWORD,
        })[0], 200)

        # Generic CRUD cannot forge workflow-owned status or comment values.
        forged_create = self.admin.request("POST", "/api/generated/screens", {
            "route": "/training/absent-v2", "data": {
                "student_id": first_student["id"], "class_id": class_ids["ABSENCE-BROWSER-STAFF"],
                "from_date": "2026-12-29", "to_date": "2026-12-29", "reason": "Forged status",
                "status": "Đồng ý",
            },
        })
        self.assertEqual(forged_create[0], 400, forged_create[1])
        forged_update = self.admin.request("POST", f"/api/generated/screens/{first_absence['id']}", {
            "route": "/training/absent-v2", "version": first_absence["version"],
            "data": {"status": "Từ chối"},
        })
        self.assertEqual(forged_update[0], 400, forged_update[1])
        forged_comment = self.admin.request("POST", f"/api/generated/screens/{first_absence['id']}", {
            "route": "/training/absent-v2", "version": first_absence["version"],
            "data": {"comment": "Forged workflow note"},
        })
        self.assertEqual(forged_comment[0], 400, forged_comment[1])

        no_token = manager.request("POST", f"/api/training/absence/{first_absence['id']}/status", {
            "status": "Đồng ý", "patch": True,
        })
        self.assertEqual(no_token[0], 428, no_token[1])
        invalid_status = manager.request("POST", f"/api/training/absence/{first_absence['id']}/status", {
            "status": "Tự duyệt", "version": first_absence["version"],
        })
        self.assertEqual(invalid_status[0], 400, invalid_status[1])
        changed = manager.request("POST", f"/api/training/absence/{first_absence['id']}/status", {
            "status": "Đồng ý", "version": first_absence["version"],
        })
        self.assertEqual(changed[0], 200, changed[1])
        self.assertEqual(changed[1]["data"]["data"]["status"], "Đồng ý")
        stale = manager.request("POST", f"/api/training/absence/{first_absence['id']}/status", {
            "status": "Từ chối", "version": first_absence["version"],
        })
        self.assertEqual(stale[0], 409, stale[1])
        comment = manager.request("POST", f"/api/training/absence/{first_absence['id']}/comment", {
            "comment": "Đã trao đổi với phụ huynh", "version": changed[1]["data"]["version"],
        })
        self.assertEqual(comment[0], 200, comment[1])
        self.assertEqual(comment[1]["data"]["data"]["comment"], "Đã trao đổi với phụ huynh")
        history = manager.request("GET", f"/api/training/absence/{first_absence['id']}/history")
        self.assertEqual(history[0], 200, history[1])
        self.assertEqual([item["action"] for item in history[1]["data"]], [
            "ABSENCE_STATUS_CHANGED", "ABSENCE_COMMENT_ADDED",
        ])
        self.assertEqual(history[1]["data"][0]["details"]["to_status"], "Đồng ý")
        self.assertEqual(history[1]["data"][1]["details"]["comment"], "Đã trao đổi với phụ huynh")

        teacher = ApiClient(self.server)
        self.assertEqual(teacher.request("POST", "/api/auth/login", {
            "login": "absence_browser_teacher_sale", "password": TEST_PASSWORD,
        })[0], 200)
        denied = teacher.request("POST", f"/api/training/absence/{first_absence['id']}/status", {
            "status": "Từ chối", "version": comment[1]["data"]["version"],
        })
        self.assertEqual(denied[0], 403, denied[1])


if __name__ == "__main__":
    unittest.main()
