"""Persisted course skills and course-level tests used by the create wizard."""
import os
import tempfile
import threading
import unittest
from pathlib import Path
from unittest.mock import patch

from app import create_server
from test_app import ApiClient


class CourseWizardApiTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory(prefix="center-edu-course-wizard-")
        self.env = patch.dict(os.environ, {"CENTER_EDU_ADMIN_PASSWORD": "test-course-wizard"})
        self.env.start()
        self.server = create_server(Path(self.tmp.name) / "center.sqlite3", "127.0.0.1", 0, production=True)
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        self.thread.start()
        self.client = ApiClient(self.server)
        self.assertEqual(self.client.request("POST", "/api/auth/login", {"login": "admin", "password": "test-course-wizard"})[0], 200)

    def tearDown(self):
        self.server.shutdown()
        self.server.server_close()
        self.server.service.close()
        self.env.stop()
        self.tmp.cleanup()

    def request(self, method, path, body=None, expected=200):
        status, result = self.client.request(method, path, body)
        self.assertEqual(status, expected, result)
        return result["data"] if result.get("ok") else result["error"]

    def test_skill_and_assignment_crud_persist_across_reads(self):
        course = self.request("POST", "/api/courses", {"code": "TEST-WIZARD", "name": "Wizard"}, 201)
        course_id = course["id"]
        skill_url = f"/api/courses/{course_id}/skills"
        assignment_url = f"/api/courses/{course_id}/assignments"
        self.assertEqual(self.request("GET", skill_url), [])
        self.assertEqual(self.request("GET", assignment_url), [])
        skill = self.request("POST", skill_url, {"name": "Nghe", "assessment_type": "NUMBER", "max_grade": 10}, 201)
        self.assertEqual(skill["max_grade"], 10)
        self.assertEqual(self.request("GET", skill_url)[0]["name"], "Nghe")
        character = self.request("POST", skill_url, {
            "name": "Nói", "assessment_type": "CHAR", "symbols": [{"symbol": "A", "grade": 10}],
        }, 201)
        self.assertEqual(character["symbols"], [{"symbol": "A", "grade": 10}])
        edited = self.request("POST", f"/api/course-skills/{skill['id']}", {"name": "Nghe hiểu"})
        self.assertEqual(edited["name"], "Nghe hiểu")
        self.assertEqual(self.request("POST", skill_url, {"name": "Nghe hiểu"}, 409)["code"], "DUPLICATE_SKILL")
        assignment = self.request("POST", assignment_url, {
            "name": "Kiểm tra đầu khóa", "schedule_type": "CURRICULUM", "session_number": 1,
            "skill_ids": [skill["id"], character["id"]],
        }, 201)
        self.assertEqual(assignment["skill_ids"], [skill["id"], character["id"]])
        self.assertEqual(self.request("GET", f"/api/courses/{course_id}")["test_count"], 1)
        updated = self.request("POST", f"/api/course-assignments/{assignment['id']}", {
            "schedule_type": "STUDENT_PROGRESS", "session_number": 2,
            "skill_ids": [character["id"]], "status": "Tạm khóa",
        })
        self.assertEqual(updated["session_number"], 2)
        self.assertEqual(updated["active"], 0)
        self.assertEqual(updated["skill_ids"], [character["id"]])
        self.assertEqual(len(self.request("GET", assignment_url)), 1)
        self.request("DELETE", f"/api/course-assignments/{assignment['id']}")
        self.request("DELETE", f"/api/course-skills/{skill['id']}")
        self.assertEqual(self.request("GET", assignment_url), [])
        self.assertEqual([row["id"] for row in self.request("GET", skill_url)], [character["id"]])
        self.request("DELETE", f"/api/courses/{course_id}")
        self.assertEqual(self.request("GET", f"/api/courses/{course_id}", expected=404)["code"], "COURSE_NOT_FOUND")

    def test_assignment_rejects_skill_from_other_course(self):
        first = self.request("POST", "/api/courses", {"code": "TEST-WIZARD-A", "name": "A"}, 201)
        second = self.request("POST", "/api/courses", {"code": "TEST-WIZARD-B", "name": "B"}, 201)
        skill = self.request("POST", f"/api/courses/{first['id']}/skills", {"name": "Nghe"}, 201)
        error = self.request("POST", f"/api/courses/{second['id']}/assignments", {
            "name": "Wrong", "session_number": 1, "skill_ids": [skill["id"]],
        }, 400)
        self.assertEqual(error["code"], "VALIDATION_ERROR")

    def test_duplicate_course_code_does_not_leave_open_transaction(self):
        first = self.request("POST", "/api/courses", {"code": "UNIQUE-A", "name": "A"}, 201)
        second = self.request("POST", "/api/courses", {"code": "UNIQUE-B", "name": "B"}, 201)
        error = self.request("POST", "/api/courses", {"code": "UNIQUE-A", "name": "Duplicate"}, 409)
        self.assertEqual(error["code"], "DUPLICATE_COURSE")
        self.assertFalse(self.server.service.db.in_transaction)
        error = self.request("POST", f"/api/courses/{second['id']}", {"code": "UNIQUE-A"}, 409)
        self.assertEqual(error["code"], "DUPLICATE_COURSE")
        self.assertFalse(self.server.service.db.in_transaction)
        renamed = self.request("POST", f"/api/courses/{second['id']}", {"code": "UNIQUE-C"})
        self.assertEqual(renamed["code"], "UNIQUE-C")
        self.assertEqual(self.request("GET", f"/api/courses/{first['id']}")["code"], "UNIQUE-A")

    def test_duplicate_course_copies_skills_assignments_and_links(self):
        original = self.request("POST", "/api/courses", {"code": "COPY-SOURCE", "name": "Source"}, 201)
        skill = self.request("POST", f"/api/courses/{original['id']}/skills", {
            "name": "Nghe", "assessment_type": "CHAR", "symbols": [{"symbol": "A", "grade": 10}],
        }, 201)
        self.request("POST", f"/api/courses/{original['id']}/assignments", {
            "name": "Đầu khóa", "session_number": 1, "skill_ids": [skill["id"]],
        }, 201)
        copied = self.request("POST", f"/api/courses/{original['id']}/duplicate", {}, 201)
        self.assertNotEqual(copied["id"], original["id"])
        copied_skills = self.request("GET", f"/api/courses/{copied['id']}/skills")
        copied_assignments = self.request("GET", f"/api/courses/{copied['id']}/assignments")
        self.assertEqual(copied_skills[0]["symbols"], [{"symbol": "A", "grade": 10}])
        self.assertNotEqual(copied_skills[0]["id"], skill["id"])
        self.assertEqual(copied_assignments[0]["skill_ids"], [copied_skills[0]["id"]])
        self.request("DELETE", f"/api/courses/{original['id']}")
        self.assertEqual(len(self.request("GET", f"/api/courses/{copied['id']}/assignments")), 1)

    def test_course_with_class_cannot_be_deleted(self):
        course = self.request("POST", "/api/courses", {"code": "TEST-COURSE-IN-USE", "name": "In use"}, 201)
        db = self.server.service.db
        db.execute("INSERT INTO classes(course_id,code) VALUES(?,?)", (course["id"], "TEST-CLASS-IN-USE"))
        db.commit()
        error = self.request("DELETE", f"/api/courses/{course['id']}", expected=409)
        self.assertEqual(error["code"], "COURSE_IN_USE")
        self.assertEqual(self.request("GET", f"/api/courses/{course['id']}")["name"], "In use")

    def test_teacher_cannot_mutate_course_skills_or_assignments(self):
        course = self.request("POST", "/api/courses", {"code": "COURSE-RBAC", "name": "RBAC"}, 201)
        branch = self.request("POST", "/api/branch-manager/branches", {"code": "QA-WIZARD", "name": "QA Wizard"}, 201)
        self.request("POST", "/api/teachers", {
            "full_name": "QA Teacher", "username": "qa_wizard_teacher",
            "email": "qa_wizard_teacher@example.test", "password": "test-course-wizard", "branch_id": branch["id"],
        }, 201)
        teacher = ApiClient(self.server)
        self.assertEqual(teacher.request("POST", "/api/auth/login", {
            "login": "qa_wizard_teacher", "password": "test-course-wizard",
        })[0], 200)
        for path, body in (
            (f"/api/courses/{course['id']}/skills", {"name": "Denied"}),
            (f"/api/courses/{course['id']}/assignments", {"name": "Denied", "session_number": 1}),
        ):
            status, result = teacher.request("POST", path, body)
            self.assertEqual(status, 403, result)
        self.assertEqual(self.request("GET", f"/api/courses/{course['id']}/skills"), [])
        self.assertEqual(self.request("GET", f"/api/courses/{course['id']}/assignments"), [])
