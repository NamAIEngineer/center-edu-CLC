"""Demo-shaped XLSX lesson-plan import on a disposable SQLite database."""

import base64
import io
import os
import shutil
import subprocess
import tempfile
import threading
import unittest
import zipfile
from pathlib import Path
from unittest.mock import patch

from app import create_server
from modules.course_lecture_import import (
    MAX_ARCHIVE_FILES,
    MAX_LESSON_ROWS,
    MAX_UNPACKED_BYTES,
    LessonWorkbookError,
    parse_lesson_workbook,
)
from test_app import ApiClient


ROOT = Path(__file__).resolve().parent.parent
TEMPLATE = ROOT / "static/templates/easyup-lesson-plan-template.xlsx"


class CourseLectureImportTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory(prefix="center-edu-lecture-import-")
        self.db_path = Path(self.tmp.name) / "isolated.sqlite3"
        self.env = patch.dict(os.environ, {"CENTER_EDU_ADMIN_PASSWORD": "test-lesson-import"})
        self.env.start()
        self.start_server()
        self.admin = ApiClient(self.server)
        self.assertEqual(self.admin.request("POST", "/api/auth/login", {
            "login": "admin", "password": "test-lesson-import",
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

    def create_course(self, name="QA-LESSON-IMPORT"):
        course = self.request("POST", "/api/courses", {"name": name, "sessions_count": 4}, 201)
        return int(course["id"])

    def workbook_payload(self):
        data = TEMPLATE.read_bytes()
        return {
            "filename": TEMPLATE.name,
            "content_base64": base64.b64encode(data).decode("ascii"),
        }

    @staticmethod
    def make_workbook(sheet_xml, *, target="worksheets/sheet1.xml", target_mode="", extra_files=None):
        buffer = io.BytesIO()
        relationship_attributes = f' TargetMode="{target_mode}"' if target_mode else ""
        with zipfile.ZipFile(buffer, "w", zipfile.ZIP_DEFLATED) as archive:
            archive.writestr(
                "xl/workbook.xml",
                '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" '
                'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">'
                '<sheets><sheet name="Lessons" sheetId="1" r:id="rId1"/></sheets></workbook>',
            )
            archive.writestr(
                "xl/_rels/workbook.xml.rels",
                '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
                f'<Relationship Id="rId1" Type="worksheet" Target="{target}"{relationship_attributes}/>'
                "</Relationships>",
            )
            if target == "worksheets/sheet1.xml":
                archive.writestr("xl/worksheets/sheet1.xml", sheet_xml)
            for name, content in (extra_files or {}).items():
                archive.writestr(name, content)
        return buffer.getvalue()

    @staticmethod
    def sheet(rows, *, shared=False):
        header_type = ' t="s"' if shared else ' t="inlineStr"'
        title_type = ' t="s"' if shared else ' t="inlineStr"'
        header_value = "<v>0</v>" if shared else "<is><t>STT bài học</t></is>"
        title_value = "<v>1</v>" if shared else "<is><t>Bài kiểm thử</t></is>"
        row_xml = [f'<row r="1"><c r="A1"{header_type}>{header_value}</c>'
                   f'<c r="B1"{title_type}>{"<v>2</v>" if shared else "<is><t>Tên bài giảng</t></is>"}</c></row>']
        for row_number, lesson_number, extra in rows:
            value = f'<c r="A{row_number}"><v>{lesson_number}</v></c>'
            if extra == "formula":
                value += f'<c r="B{row_number}" t="inlineStr"><f>1+1</f><is><t>Bài</t></is></c>'
            elif extra == "bad_shared_index":
                value += f'<c r="B{row_number}" t="s"><v>99</v></c>'
            elif extra == "negative_shared_index":
                value += f'<c r="B{row_number}" t="s"><v>-1</v></c>'
            else:
                value += f'<c r="B{row_number}" t="inlineStr"><is><t>Bài {lesson_number}</t></is></c>'
            row_xml.append(f'<row r="{row_number}">{value}</row>')
        return (
            '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
            "<sheetData>" + "".join(row_xml) + "</sheetData></worksheet>"
        )

    def parser_payload(self, raw):
        return {"filename": "boundary.xlsx", "content_base64": base64.b64encode(raw).decode("ascii")}

    def test_official_template_preview_import_and_reload(self):
        parsed_name, parsed_rows = parse_lesson_workbook(**self.workbook_payload())
        self.assertEqual(parsed_name, TEMPLATE.name)
        self.assertEqual(parsed_rows, [{
            "session_number": 1,
            "title": "Bài 1",
            "content": "Nội dung giảng dạy bài 1",
            "homework": "Bài tập 1",
            "equipment": "Nội dung giảng dạy bài 1",
        }])

        course_id = self.create_course()
        syllabus_url = f"/api/courses/{course_id}/syllabus"
        plans_url = f"/api/courses/{course_id}/lectures"
        preview_url = f"{plans_url}/import/preview"
        import_url = f"{plans_url}/import"
        payload = self.workbook_payload()

        preview = self.request("POST", preview_url, payload)
        self.assertEqual(preview["rows"], parsed_rows)
        self.assertTrue(preview["can_import"])
        self.assertEqual(preview["conflicts"], [])
        self.assertEqual(self.request("GET", syllabus_url)["sessions"], [])
        self.assertEqual(self.request("GET", plans_url), [])

        result = self.request("POST", import_url, payload, 201)
        self.assertEqual(result["imported"], 1)
        self.assertEqual((result["rows"][0]["session_number"], result["rows"][0]["title"],
                          result["rows"][0]["content"], result["rows"][0]["homework"],
                          result["rows"][0]["equipment"]),
                         (1, "Bài 1", "Nội dung giảng dạy bài 1", "Bài tập 1", "Nội dung giảng dạy bài 1"))
        self.assertEqual(self.request("GET", syllabus_url)["sessions"][0]["title"], "Bài 1")

        preview_again = self.request("POST", preview_url, payload)
        self.assertFalse(preview_again["can_import"])
        self.assertEqual(preview_again["conflicts"], [1])
        self.assertEqual(self.request("POST", import_url, payload, 409)["code"], "LECTURE_PLAN_IMPORT_CONFLICT")
        self.assertEqual(len(self.request("GET", plans_url)), 1, "conflict must preserve the existing plan")

        self.stop_server()
        self.start_server()
        self.admin = ApiClient(self.server)
        self.assertEqual(self.admin.request("POST", "/api/auth/login", {
            "login": "admin", "password": "test-lesson-import",
        })[0], 200)
        persisted = self.request("GET", plans_url)[0]
        self.assertEqual((persisted["title"], persisted["content"], persisted["homework"]),
                         ("Bài 1", "Nội dung giảng dạy bài 1", "Bài tập 1"))

    def test_bad_file_and_unauthenticated_import_are_rejected(self):
        course_id = self.create_course("QA-LESSON-IMPORT-VALIDATION")
        url = f"/api/courses/{course_id}/lectures/import/preview"
        invalid = {"filename": "lesson.csv", "content_base64": "YWJj"}
        self.assertEqual(self.request("POST", url, invalid, 400)["code"], "INVALID_LESSON_WORKBOOK")
        self.assertEqual(self.request("GET", f"/api/courses/{course_id}/lectures"), [])
        unauthenticated = ApiClient(self.server)
        status, result = unauthenticated.request("POST", url, self.workbook_payload())
        self.assertEqual(status, 401, result)

        branch = self.request("POST", "/api/branch-manager/branches", {
            "code": "IMPORT-ROLE", "name": "Import role test",
        }, 201)
        self.request("POST", "/api/teachers", {
            "full_name": "Import Teacher", "username": "import_teacher",
            "email": "import-teacher@example.test", "password": "import-teacher-pass",
            "branch_id": branch["id"],
        }, 201)
        teacher = ApiClient(self.server)
        self.assertEqual(teacher.request("POST", "/api/auth/login", {
            "login": "import_teacher", "password": "import-teacher-pass",
        })[0], 200)
        denied_status, denied = teacher.request("POST", url, self.workbook_payload())
        self.assertEqual((denied_status, denied["error"]["code"]), (403, "FORBIDDEN"))

    def test_workbook_parser_rejects_formula_and_invalid_shared_string_reference(self):
        formula = self.make_workbook(self.sheet([(2, 1, "formula")]))
        with self.assertRaisesRegex(LessonWorkbookError, "Không hỗ trợ công thức"):
            parse_lesson_workbook(**self.parser_payload(formula))

        malformed_shared = self.make_workbook(
            self.sheet([(2, 1, "bad_shared_index")], shared=True),
            extra_files={
                "xl/sharedStrings.xml": (
                    '<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
                    '<si><t>STT bài học</t></si><si><t>Tên bài giảng</t></si><si><t>Bài</t></si></sst>'
                ),
            },
        )
        with self.assertRaisesRegex(LessonWorkbookError, "chuỗi không hợp lệ"):
            parse_lesson_workbook(**self.parser_payload(malformed_shared))

        negative_shared = self.make_workbook(
            self.sheet([(2, 1, "negative_shared_index")], shared=True),
            extra_files={
                "xl/sharedStrings.xml": (
                    '<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
                    '<si><t>STT bài học</t></si><si><t>Tên bài giảng</t></si><si><t>Bài</t></si></sst>'
                ),
            },
        )
        with self.assertRaisesRegex(LessonWorkbookError, "chuỗi không hợp lệ"):
            parse_lesson_workbook(**self.parser_payload(negative_shared))

    def test_workbook_parser_rejects_external_and_traversal_worksheet_targets(self):
        empty_sheet = self.sheet([(2, 1, "normal")])
        external = self.make_workbook(empty_sheet, target="https://example.invalid/sheet.xml", target_mode="External")
        with self.assertRaisesRegex(LessonWorkbookError, "bên ngoài"):
            parse_lesson_workbook(**self.parser_payload(external))

        traversal = self.make_workbook(empty_sheet, target="../outside.xml")
        with self.assertRaisesRegex(LessonWorkbookError, "Đường dẫn trang tính"):
            parse_lesson_workbook(**self.parser_payload(traversal))

        unsafe_member = self.make_workbook(empty_sheet, extra_files={"xl/../outside.xml": "x"})
        with self.assertRaisesRegex(LessonWorkbookError, "đường dẫn thành phần"):
            parse_lesson_workbook(**self.parser_payload(unsafe_member))

    def test_workbook_parser_enforces_archive_and_unpacked_limits(self):
        normal_sheet = self.sheet([(2, 1, "normal")])
        too_many_files = self.make_workbook(
            normal_sheet,
            extra_files={f"xl/extra-{index}.bin": b"x" for index in range(MAX_ARCHIVE_FILES)},
        )
        with self.assertRaisesRegex(LessonWorkbookError, "quá nhiều thành phần"):
            parse_lesson_workbook(**self.parser_payload(too_many_files))

        oversized_unpacked = self.make_workbook(
            normal_sheet,
            extra_files={"xl/large.bin": b"0" * (MAX_UNPACKED_BYTES + 1)},
        )
        self.assertLess(len(oversized_unpacked), 1024 * 1024, "fixture should be small after ZIP compression")
        with self.assertRaisesRegex(LessonWorkbookError, "vượt giới hạn giải nén") as raised:
            parse_lesson_workbook(**self.parser_payload(oversized_unpacked))
        self.assertEqual(raised.exception.status, 413)

    def test_workbook_parser_validates_duplicate_and_row_count_boundaries(self):
        duplicate = self.make_workbook(self.sheet([(2, 1, "normal"), (3, 1, "normal")]))
        with self.assertRaisesRegex(LessonWorkbookError, "bị lặp"):
            parse_lesson_workbook(**self.parser_payload(duplicate))

        accepted_rows = [(number + 1, number, "normal") for number in range(1, MAX_LESSON_ROWS + 1)]
        boundary = self.make_workbook(self.sheet(accepted_rows))
        _name, parsed = parse_lesson_workbook(**self.parser_payload(boundary))
        self.assertEqual(len(parsed), MAX_LESSON_ROWS)
        self.assertEqual(parsed[-1]["session_number"], MAX_LESSON_ROWS)

        out_of_range = self.make_workbook(self.sheet([(2, MAX_LESSON_ROWS + 1, "normal")]))
        with self.assertRaisesRegex(LessonWorkbookError, "khoảng 1"):
            parse_lesson_workbook(**self.parser_payload(out_of_range))

    @unittest.skipUnless(shutil.which("node"), "Node.js is needed for the browser flow")
    def test_browser_import_preview_save_reload_desktop_and_mobile(self):
        script = Path(__file__).parent / "browser" / "course-lecture-import.mjs"
        screenshots = ROOT / "docs/qa/course-lecture-import-20261224/screenshots"
        screenshots.mkdir(parents=True, exist_ok=True)
        paths = {
            "empty": screenshots / "lesson-import-empty.png",
            "preview": screenshots / "lesson-import-preview.png",
            "saved": screenshots / "lesson-import-saved.png",
            "mobile": screenshots / "lesson-import-preview-mobile.png",
        }
        env = os.environ.copy()
        env.update({
            "CENTER_EDU_TEST_BASE": f"http://127.0.0.1:{self.server.server_port}",
            "CENTER_EDU_TEST_PASSWORD": "test-lesson-import",
            "CENTER_EDU_TEST_TEMPLATE": str(TEMPLATE),
            **{f"CENTER_EDU_TEST_SCREENSHOT_{key.upper()}": str(value) for key, value in paths.items()},
        })
        result = subprocess.run(
            [shutil.which("node"), str(script)], cwd=ROOT, env=env,
            text=True, capture_output=True, timeout=120,
        )
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        for path in paths.values():
            self.assertTrue(path.is_file(), path)


if __name__ == "__main__":
    unittest.main()
