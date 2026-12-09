"""Linked course lecture plans on an isolated SQLite database."""
import base64
import os
import shutil
import subprocess
import tempfile
import threading
import unittest
from pathlib import Path
from unittest.mock import patch

from app import create_server, password_hash
from modules.html_sanitizer import sanitize_rich_text
from test_app import ApiClient


class CourseLecturePlanCandidateTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory(prefix="center-edu-lecture-plan-")
        self.db_path = Path(self.tmp.name) / "candidate.sqlite3"
        self.env = patch.dict(os.environ, {"CENTER_EDU_ADMIN_PASSWORD": "test-lecture-plan"})
        self.env.start()
        self.start_server()
        self.admin = ApiClient(self.server)
        self.assertEqual(self.admin.request("POST", "/api/auth/login", {
            "login": "admin", "password": "test-lecture-plan",
        })[0], 200)

    def start_server(self):
        self.server = create_server(self.db_path, "127.0.0.1", 0, production=True)
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        self.thread.start()

    def stop_server(self):
        self.server.shutdown()
        self.server.server_close()
        self.server.service.close()

    def tearDown(self):
        self.stop_server()
        self.env.stop()
        self.tmp.cleanup()

    def request(self, method, path, body=None, expected=200, client=None):
        status, result = (client or self.admin).request(method, path, body)
        self.assertEqual(status, expected, result)
        return result.get("data", result.get("error"))

    def test_lesson_plan_edit_uses_registered_two_id_route(self):
        training_routes = (Path(__file__).parent.parent / "static/modules/training_routes.js").read_text()
        app_routes = (Path(__file__).parent.parent / "static/app.js").read_text()
        self.assertIn("/training/course/curriculum/edit-lecture/:courseId/:lectureId", training_routes)
        self.assertIn("screenRenderers.get('/training/course/curriculum/edit-lecture/:courseId/:lectureId')", app_routes)
        self.assertIn("curriculum\\/edit-lecture\\/\\d+\\/\\d+", app_routes)

    def create_course_with_session(self, code="LECTURE-PLAN"):
        course = self.request("POST", "/api/courses", {
            "code": code, "name": code, "sessions_count": 4,
        }, 201)
        course_id = course["id"]
        self.request("POST", f"/api/courses/{course_id}/syllabus/sessions", {
            "session_number": 1, "title": "Present Simple", "content": "Review the lesson",
        })
        syllabus_pdf = b"%PDF-1.4\noriginal syllabus file"
        self.request("POST", f"/api/courses/{course_id}/syllabus/document", {
            "filename": "original.pdf", "content_base64": base64.b64encode(syllabus_pdf).decode(),
        })
        return course_id, syllabus_pdf

    def test_linked_plan_crud_file_reload_and_session_delete_guard(self):
        course_id, syllabus_pdf = self.create_course_with_session()
        syllabus_url = f"/api/courses/{course_id}/syllabus"
        plan_url = f"/api/courses/{course_id}/lectures"
        self.assertEqual(self.request("GET", plan_url), [])

        attachment = b"%PDF-1.7\nlecture notes"
        plan = self.request("POST", plan_url, {
            "session_number": 1, "title": "Teacher notes", "content": "Warm up\nPractice",
            "homework": "Page 10", "equipment": "Whiteboard", "attachment_name": "lesson.pdf",
            "attachment_base64": base64.b64encode(attachment).decode(),
        }, 201)
        self.assertEqual((plan["session_number"], plan["lesson_title"], plan["title"]), (1, "Present Simple", "Teacher notes"))
        self.assertNotIn("attachment_data", plan)
        self.assertEqual(self.request("GET", plan_url)[0]["homework"], "Page 10")
        self.assertEqual(self.request("GET", f"{plan_url}/{plan['id']}/file")["file_name"], "lesson.pdf")
        self.assertEqual(base64.b64decode(self.request("GET", f"{plan_url}/{plan['id']}/file")["file_base64"]), attachment)

        updated = self.request("POST", f"{plan_url}/{plan['id']}", {
            "title": "Teacher notes edited", "content": "Updated steps", "homework": "Page 12",
            "equipment": "Projector", "clear_attachment": True,
        })
        self.assertEqual((updated["title"], updated["content"], updated["homework"], updated["equipment"]),
                         ("Teacher notes edited", "Updated steps", "Page 12", "Projector"))
        self.assertEqual(updated["attachment_name"], "")
        self.assertEqual(self.request("DELETE", f"{syllabus_url}/sessions/1", expected=409)["code"],
                         "SYLLABUS_SESSION_HAS_LECTURE_PLAN")
        self.assertEqual(self.request("GET", syllabus_url)["sessions"][0]["title"], "Present Simple")

        self.stop_server()
        self.start_server()
        self.admin = ApiClient(self.server)
        self.assertEqual(self.admin.request("POST", "/api/auth/login", {
            "login": "admin", "password": "test-lecture-plan",
        })[0], 200)
        persisted = self.request("GET", plan_url)[0]
        self.assertEqual((persisted["title"], persisted["homework"]), ("Teacher notes edited", "Page 12"))
        self.assertEqual(base64.b64decode(self.request("GET", f"{syllabus_url}/document")["content_base64"]), syllabus_pdf)
        self.request("DELETE", f"{plan_url}/{plan['id']}")
        self.request("DELETE", f"{syllabus_url}/sessions/1")
        self.assertEqual(self.request("GET", syllabus_url)["sessions"], [])
        self.assertEqual(self.request("GET", f"{syllabus_url}/document")["filename"], "original.pdf")

    def test_multiple_lecture_files_crud_scope_and_aggregate_limit(self):
        course_id, _ = self.create_course_with_session("LECTURE-MULTI-FILES")
        plan_url = f"/api/courses/{course_id}/lectures"
        pdf_bytes = b"%PDF-1.7\nlecture notes"
        png_bytes = b"\x89PNG\r\n\x1a\nsmall fixture"
        plan = self.request("POST", plan_url, {
            "session_number": 1, "title": "Lesson files", "attachments": [
                {"file_name": "notes.pdf", "file_base64": base64.b64encode(pdf_bytes).decode()},
                {"file_name": "diagram.png", "file_base64": base64.b64encode(png_bytes).decode()},
            ],
        }, 201)
        self.assertEqual([item["file_name"] for item in plan["attachments"]], ["notes.pdf", "diagram.png"])
        file_ids = [item["id"] for item in plan["attachments"]]
        self.assertEqual(len(set(file_ids)), 2)
        for item, expected_bytes in zip(plan["attachments"], (pdf_bytes, png_bytes)):
            file_data = self.request("GET", f"{plan_url}/{plan['id']}/file?attachment_id={item['id']}")
            self.assertEqual(file_data["file_name"], item["file_name"])
            self.assertEqual(base64.b64decode(file_data["file_base64"]), expected_bytes)

        # The compatibility URL still downloads the first attachment.
        default_file = self.request("GET", f"{plan_url}/{plan['id']}/file")
        self.assertEqual(default_file["file_name"], "notes.pdf")
        self.assertEqual(base64.b64decode(default_file["file_base64"]), pdf_bytes)

        edited = self.request("POST", f"{plan_url}/{plan['id']}", {
            "title": "Lesson files edited", "attachments": [{"id": file_ids[0]}],
        })
        self.assertEqual([item["file_name"] for item in edited["attachments"]], ["notes.pdf"])
        self.assertEqual(self.request("GET", f"{plan_url}/{plan['id']}/file?attachment_id={file_ids[1]}", expected=404)["code"],
                         "LECTURE_PLAN_FILE_NOT_FOUND")

        other_course_id, _ = self.create_course_with_session("LECTURE-MULTI-FILES-SCOPE")
        other_plan = self.request("POST", f"/api/courses/{other_course_id}/lectures", {
            "session_number": 1, "title": "Scoped plan",
        }, 201)
        self.assertEqual(self.request(
            "GET", f"/api/courses/{other_course_id}/lectures/{other_plan['id']}/file?attachment_id={file_ids[0]}",
            expected=404,
        )["code"], "LECTURE_PLAN_FILE_NOT_FOUND")
        status, error = self.admin.request("POST", f"/api/courses/{other_course_id}/lectures/{other_plan['id']}", {
            "attachments": [{"id": file_ids[0]}],
        })
        self.assertEqual((status, error["error"]["code"]), (404, "LECTURE_PLAN_FILE_NOT_FOUND"))

        chunk = b"%PDF-" + (b"x" * (int(2.6 * 1024 * 1024) - len(b"%PDF-")))
        status, error = self.admin.request("POST", f"/api/courses/{other_course_id}/lectures", {
            "session_number": 1, "title": "Aggregate too large", "attachments": [
                {"file_name": "first.pdf", "file_base64": base64.b64encode(chunk).decode()},
                {"file_name": "second.pdf", "file_base64": base64.b64encode(chunk).decode()},
            ],
        })
        self.assertEqual(status, 413, error)
        self.assertEqual(error["error"]["message"], "Tổng dung lượng tệp bài giảng tối đa 5 MiB")
        self.assertEqual(len(self.request("GET", f"/api/courses/{other_course_id}/lectures")), 1)

    def test_legacy_attachment_backfill_is_idempotent(self):
        course_id, _ = self.create_course_with_session("LECTURE-LEGACY-BACKFILL")
        plan_url = f"/api/courses/{course_id}/lectures"
        plan = self.request("POST", plan_url, {"session_number": 1, "title": "Old attachment"}, 201)
        legacy_bytes = b"%PDF-1.4\nlegacy attachment"
        self.server.service.db.execute(
            "UPDATE course_lecture_plans SET attachment_name=?,attachment_type=?,attachment_data=? WHERE id=?",
            ("legacy.pdf", "application/pdf", legacy_bytes, plan["id"]),
        )
        self.server.service.db.execute("DELETE FROM course_lecture_plan_files WHERE lecture_id=?", (plan["id"],))
        self.server.service.db.commit()

        self.stop_server()
        self.start_server()
        self.admin = ApiClient(self.server)
        self.assertEqual(self.admin.request("POST", "/api/auth/login", {
            "login": "admin", "password": "test-lecture-plan",
        })[0], 200)
        migrated = self.request("GET", plan_url)[0]["attachments"]
        self.assertEqual(len(migrated), 1)
        self.assertEqual(migrated[0]["file_name"], "legacy.pdf")
        self.assertEqual(migrated[0]["is_legacy"], 1)
        self.assertEqual(base64.b64decode(self.request(
            "GET", f"{plan_url}/{plan['id']}/file?attachment_id={migrated[0]['id']}"
        )["file_base64"]), legacy_bytes)

        self.stop_server()
        self.start_server()
        self.admin = ApiClient(self.server)
        self.assertEqual(self.admin.request("POST", "/api/auth/login", {
            "login": "admin", "password": "test-lecture-plan",
        })[0], 200)
        self.assertEqual(self.server.service.db.execute(
            "SELECT COUNT(*) FROM course_lecture_plan_files WHERE lecture_id=?", (plan["id"],),
        ).fetchone()[0], 1)

    def test_invalid_plan_and_attachment_inputs_are_rejected(self):
        course_id, _ = self.create_course_with_session("LECTURE-VALIDATION")
        plan_url = f"/api/courses/{course_id}/lectures"
        invalid_inputs = (
            ({"session_number": 1, "title": ""}, 400, "VALIDATION_ERROR"),
            ({"session_number": 2, "title": "No lesson link"}, 404, "SYLLABUS_SESSION_NOT_FOUND"),
            ({"session_number": 1, "title": "Too long", "homework": "x" * 10001}, 400, "VALIDATION_ERROR"),
            ({"session_number": 1, "title": "Wrong type", "attachment_name": "bad.exe", "attachment_base64": "YWJj"}, 400, "VALIDATION_ERROR"),
            ({"session_number": 1, "title": "Wrong signature", "attachment_name": "fake.pdf", "attachment_base64": base64.b64encode(b"not a pdf").decode()}, 400, "VALIDATION_ERROR"),
        )
        for body, status, code in invalid_inputs:
            self.assertEqual(self.request("POST", plan_url, body, status)["code"], code)

        maximum_size = 5 * 1024 * 1024
        maximum_pdf = b"%PDF-" + (b"x" * (maximum_size - len(b"%PDF-")))
        self.assertEqual(len(maximum_pdf), maximum_size)
        accepted = self.request("POST", plan_url, {
            "session_number": 1, "title": "Maximum size", "attachment_name": "maximum.pdf",
            "attachment_base64": base64.b64encode(maximum_pdf).decode(),
        }, 201)
        self.assertEqual(accepted["attachment_name"], "maximum.pdf")
        self.assertEqual(self.request("GET", plan_url)[0]["title"], "Maximum size")

        oversized = b"%PDF-" + (b"x" * (maximum_size + 1 - len(b"%PDF-")))
        self.assertEqual(len(oversized), 5 * 1024 * 1024 + 1)
        self.assertEqual(self.request("POST", plan_url, {
            "session_number": 1, "title": "Oversized", "attachment_name": "large.pdf",
            "attachment_base64": base64.b64encode(oversized).decode(),
        }, 413)["code"], "PAYLOAD_TOO_LARGE")
        self.assertEqual(len(self.request("GET", plan_url)), 1)

    def test_rich_text_is_sanitized_on_write_and_read(self):
        course_id, _ = self.create_course_with_session("LECTURE-RICH-TEXT")
        plan_url = f"/api/courses/{course_id}/lectures"
        unsafe = (
            '<p onclick="window.__xss=1">Safe <strong>bold</strong></p>'
            '<script>window.__xss_script=1</script><img src=x onerror="window.__xss_img=1">'
            '<a href="JaVaScRiPt:window.__xss_link=1">blocked link</a>'
            '<a href="https://example.com">safe link</a>'
            '<table onclick="bad"><tbody><tr><td><s>strike</s><strike>crossed</strike><sub>2</sub><sup>3</sup><hr>'
            '<a href="javascript:bad">blocked table link</a></td></tr></tbody></table>'
        )
        plan = self.request("POST", plan_url, {
            "session_number": 1, "title": "Rich content", "content": unsafe,
        }, 201)
        self.assertIn("<strong>bold</strong>", plan["content"])
        self.assertIn('<a href="https://example.com" rel="noopener noreferrer">safe link</a>', plan["content"])
        self.assertIn("<table><tbody><tr><td><s>strike</s><strike>crossed</strike><sub>2</sub><sup>3</sup><hr>", plan["content"])
        self.assertIn("blocked table link", plan["content"])
        self.assertIn("blocked link", plan["content"])
        for marker in ("onclick", "onerror", "<script", "<img", "javascript:", "__xss"):
            self.assertNotIn(marker, plan["content"])

        # Legacy or out-of-band stored HTML is sanitized at the read boundary too.
        self.server.service.db.execute(
            "UPDATE course_lecture_plans SET content=? WHERE id=?",
            ('<svg onload="window.__xss_svg=1"></svg><p>Legacy safe text</p>', plan["id"]),
        )
        self.server.service.db.commit()
        fetched = self.request("GET", plan_url)[0]
        self.assertEqual(fetched["content"], "<p>Legacy safe text</p>")
        self.assertNotIn("onload", fetched["content"])

    def test_inline_images_are_scoped_to_course_plans_and_bounded(self):
        course_id, _ = self.create_course_with_session("LECTURE-INLINE-IMAGE")
        plan_url = f"/api/courses/{course_id}/lectures"
        image_bytes = (Path(__file__).parent.parent / "static" / "images" / "reference-logo.png").read_bytes()
        self.assertLessEqual(len(image_bytes), 256 * 1024)
        image_data = base64.b64encode(image_bytes).decode("ascii")
        data_url = f"data:image/png;base64,{image_data}"
        plan = self.request("POST", plan_url, {
            "session_number": 1,
            "title": "Inline image lesson",
            "content": (
                '<p>See the diagram</p>'
                f'<img src="{data_url}" alt="Course diagram &amp; steps" onerror="alert(1)">'
                '<img src="https://example.com/tracker.png" alt="external">'
                '<img src="data:image/svg+xml;base64,PHN2Zy8+" alt="svg">'
            ),
        }, 201)
        self.assertIn(f'<img src="{data_url}" alt="Course diagram &amp; steps" loading="lazy" referrerpolicy="no-referrer">', plan["content"])
        self.assertEqual(plan["content"].count("<img "), 1)
        for marker in ("onerror", "tracker.png", "image/svg+xml", "javascript:"):
            self.assertNotIn(marker, plan["content"])
        self.assertEqual(self.request("GET", plan_url)[0]["content"], plan["content"])

        # The shared/public sanitizer continues to deny images unless the
        # course-lesson boundary explicitly opts into its bounded image rule.
        self.assertEqual(sanitize_rich_text(f'<img src="{data_url}" alt="public">'), "")
        oversized = b"\x89PNG\r\n\x1a\n" + (b"x" * (256 * 1024 - 7))
        too_large = "data:image/png;base64," + base64.b64encode(oversized).decode("ascii")
        self.assertNotIn("<img", sanitize_rich_text(f'<img src="{too_large}" alt="large">', allow_inline_images=True))

    def test_course_read_scope_and_write_role(self):
        course_id, _ = self.create_course_with_session("LECTURE-RBAC")
        scoped_attachment = b"%PDF-1.4\nscoped attachment"
        plan = self.request("POST", f"/api/courses/{course_id}/lectures", {
            "session_number": 1, "title": "Scoped plan", "attachment_name": "scope.pdf",
            "attachment_base64": base64.b64encode(scoped_attachment).decode(),
        }, 201)
        branch = self.request("POST", "/api/branch-manager/branches", {
            "code": "LECTURE-RBAC-B", "name": "Lecture test branch",
        }, 201)
        self.request("POST", "/api/teachers", {
            "full_name": "Lecture Teacher", "username": "lecture_teacher",
            "email": "lecture_teacher@example.test", "password": "teacher-pass", "branch_id": branch["id"],
        }, 201)
        teacher = ApiClient(self.server)
        self.assertEqual(teacher.request("POST", "/api/auth/login", {
            "login": "lecture_teacher", "password": "teacher-pass",
        })[0], 200)
        self.assertEqual(teacher.request("GET", f"/api/courses/{course_id}/lectures")[0], 404)
        teacher_id = self.server.service.db.execute(
            "SELECT id FROM users WHERE username=?", ("lecture_teacher",),
        ).fetchone()[0]
        self.server.service.db.execute(
            "INSERT INTO classes(course_id,code,teacher_id) VALUES(?,?,?)",
            (course_id, "LECTURE-RBAC-CLASS", teacher_id),
        )
        self.server.service.db.commit()
        self.assertEqual(teacher.request("GET", f"/api/courses/{course_id}/lectures")[0], 200)
        self.assertEqual(teacher.request("GET", f"/api/courses/{course_id}/lectures/{plan['id']}/file")[0], 200)
        status, error = teacher.request("POST", f"/api/courses/{course_id}/lectures/{plan['id']}", {"title": "Denied"})
        self.assertEqual((status, error["error"]["code"]), (403, "FORBIDDEN"))

        # Route access is checked at the API boundary too. Sale-only staff and
        # branch managers can have valid sessions without course-page access.
        sale = self.request("POST", "/api/staff", {
            "fullname": "Lecture Sale", "username": "lecture_sale", "email": "lecture_sale@example.test",
            "password": "sale-pass", "roles": ["Nhân viên sale"], "branch_id": branch["id"],
        }, 201)
        branch_manager = self.request("POST", "/api/staff", {
            "fullname": "Lecture Branch Manager", "username": "lecture_bm", "email": "lecture_bm@example.test",
            "password": "branch-pass", "role": "BRANCH_MANAGER", "roles": ["Quản lý trung tâm"],
            "branch_id": branch["id"],
        }, 201)
        for client, login, password in ((ApiClient(self.server), "lecture_sale", "sale-pass"),
                                       (ApiClient(self.server), "lecture_bm", "branch-pass")):
            self.assertEqual(client.request("POST", "/api/auth/login", {"login": login, "password": password})[0], 200)
            self.assertEqual(client.request("GET", f"/api/courses/{course_id}/lectures")[0], 403)
            self.assertEqual(client.request("GET", f"/api/courses/{course_id}/lectures/{plan['id']}/file")[0], 403)

        training_staff = self.request("POST", "/api/staff", {
            "fullname": "Lecture Training Staff", "username": "lecture_training", "email": "lecture_training@example.test",
            "password": "training-pass", "roles": ["Quản lý đào tạo"], "branch_id": branch["id"],
        }, 201)
        training_client = ApiClient(self.server)
        self.assertEqual(training_client.request("POST", "/api/auth/login", {
            "login": "lecture_training", "password": "training-pass",
        })[0], 200)
        self.assertEqual(training_client.request("GET", f"/api/courses/{course_id}/lectures")[0], 200)

        # Students can read only a course with an active enrollment.
        db = self.server.service.db
        for username in ("lecture_student", "lecture_student_other"):
            db.execute("INSERT INTO users(username,email,full_name,password_hash,role) VALUES(?,?,?,?,?)", (
                username, f"{username}@example.test", username, password_hash("student-pass"), "STUDENT",
            ))
            user_id = db.execute("SELECT id FROM users WHERE username=?", (username,)).fetchone()[0]
            db.execute("INSERT INTO students(user_id,student_code,full_name,email) VALUES(?,?,?,?)", (
                user_id, username.upper(), username, f"{username}@example.test",
            ))
        student_id = db.execute("SELECT id FROM students WHERE student_code='LECTURE_STUDENT'").fetchone()[0]
        class_id = db.execute("SELECT id FROM classes WHERE code='LECTURE-RBAC-CLASS'").fetchone()[0]
        db.execute("INSERT INTO enrollments(class_id,student_id,status) VALUES(?,?,'ENROLLED')", (class_id, student_id))
        db.commit()
        for username, expected in (("lecture_student", 200), ("lecture_student_other", 404)):
            client = ApiClient(self.server)
            self.assertEqual(client.request("POST", "/api/auth/login", {"login": username, "password": "student-pass"})[0], 200)
            self.assertEqual(client.request("GET", f"/api/courses/{course_id}/lectures")[0], expected)
            self.assertEqual(client.request("GET", f"/api/courses/{course_id}/lectures/{plan['id']}/file")[0], expected if username == "lecture_student" else 404)

    def test_plan_mutations_roll_back_when_audit_fails(self):
        course_id, _ = self.create_course_with_session("LECTURE-AUDIT-ROLLBACK")
        plan_url = f"/api/courses/{course_id}/lectures"
        actor = self.server.service.db.execute("SELECT * FROM users WHERE username='admin'").fetchone()
        with patch.object(self.server.service, "audit", side_effect=RuntimeError("audit unavailable")):
            with self.assertRaisesRegex(RuntimeError, "audit unavailable"):
                self.server.service.save_course_lecture_plan(actor, course_id, {"session_number": 1, "title": "Not committed"})
        self.assertFalse(self.server.service.db.in_transaction)
        self.assertEqual(self.request("GET", plan_url), [])

        plan = self.request("POST", plan_url, {"session_number": 1, "title": "Original"}, 201)
        with patch.object(self.server.service, "audit", side_effect=RuntimeError("audit unavailable")):
            with self.assertRaisesRegex(RuntimeError, "audit unavailable"):
                self.server.service.save_course_lecture_plan(actor, course_id, {"title": "Changed"}, plan["id"])
            with self.assertRaisesRegex(RuntimeError, "audit unavailable"):
                self.server.service.delete_course_lecture_plan(actor, course_id, plan["id"])
        persisted = self.request("GET", plan_url)[0]
        self.assertEqual(persisted["title"], "Original")

    @unittest.skipUnless(shutil.which("node"), "Node.js is needed for the browser flow")
    def test_browser_create_edit_reload_download_and_delete(self):
        script = Path(__file__).parent / "browser" / "course-lecture-plan-candidate.mjs"
        artifact_dir = Path(__file__).parent.parent / "docs" / "qa" / "lesson-plan-rich-text-20261208" / "screenshots"
        screenshot = artifact_dir / "lesson-plan-after-edit-reload.png"
        mobile_screenshot = artifact_dir / "lesson-plan-mobile.png"
        edit_mobile_screenshot = artifact_dir / "lesson-plan-edit-mobile.png"
        create_list_screenshot = artifact_dir / "lesson-plan-before-create.png"
        create_form_screenshot = artifact_dir / "lesson-plan-create-form.png"
        created_list_screenshot = artifact_dir / "lesson-plan-after-create.png"
        edit_form_screenshot = artifact_dir / "lesson-plan-edit-form.png"
        inline_image_screenshot = artifact_dir / "lesson-plan-inline-image-insert.png"
        empty_plans_screenshot = artifact_dir / "lesson-plan-empty-without-sessions.png"
        artifact_dir.mkdir(parents=True, exist_ok=True)
        env = os.environ.copy()
        env.update({
            "CENTER_EDU_TEST_BASE": f"http://127.0.0.1:{self.server.server_port}",
            "CENTER_EDU_TEST_PASSWORD": "test-lecture-plan",
            "CENTER_EDU_TEST_SCREENSHOT": str(screenshot),
            "CENTER_EDU_TEST_SCREENSHOT_MOBILE": str(mobile_screenshot),
            "CENTER_EDU_TEST_SCREENSHOT_EDIT_MOBILE": str(edit_mobile_screenshot),
            "CENTER_EDU_TEST_SCREENSHOT_CREATE_LIST": str(create_list_screenshot),
            "CENTER_EDU_TEST_SCREENSHOT_CREATE_FORM": str(create_form_screenshot),
            "CENTER_EDU_TEST_SCREENSHOT_CREATED_LIST": str(created_list_screenshot),
            "CENTER_EDU_TEST_SCREENSHOT_EDIT_FORM": str(edit_form_screenshot),
            "CENTER_EDU_TEST_SCREENSHOT_INLINE_IMAGE": str(inline_image_screenshot),
            "CENTER_EDU_TEST_SCREENSHOT_EMPTY_PLANS": str(empty_plans_screenshot),
        })
        result = subprocess.run(
            [shutil.which("node"), str(script)], cwd=Path(__file__).parent.parent,
            env=env, text=True, capture_output=True, timeout=120,
        )
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        for evidence in (screenshot, mobile_screenshot, create_list_screenshot, create_form_screenshot, created_list_screenshot, edit_form_screenshot, inline_image_screenshot):
            self.assertTrue(evidence.is_file(), evidence)
