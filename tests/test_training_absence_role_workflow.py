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

from app import create_server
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
        course_id = self.admin.request("GET", "/api/courses")[1]["data"][0]["id"]

        staff = self.admin.request("POST", "/api/staff", {
            "fullname": "Absence Browser Sale Teacher", "username": "absence_browser_teacher_sale",
            "email": "absence-browser-teacher-sale@example.test", "password": TEST_PASSWORD,
            "branch_id": branch_id, "roles": ["Giáo viên", "Nhân viên sale"],
        })
        self.assertEqual(staff[0], 201, staff)
        staff_id = staff[1]["data"]["id"]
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


if __name__ == "__main__":
    unittest.main()
