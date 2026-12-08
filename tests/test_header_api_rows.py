from __future__ import annotations

import tempfile
import threading
import unittest
import json
from pathlib import Path
from urllib.parse import quote

from app import create_server, sanitize_customer_payload
from test_app import ApiClient, TEST_PASSWORD


class HeaderApiRowsTests(unittest.TestCase):
    def setUp(self) -> None:
        self.tmp = tempfile.TemporaryDirectory()
        self.server = create_server(Path(self.tmp.name) / "center.sqlite3", "127.0.0.1", 0)
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        self.thread.start()
        self.client = ApiClient(self.server)
        status, payload = self.client.request(
            "POST", "/api/auth/login",
            {"login": "admin", "password": TEST_PASSWORD},
        )
        self.assertEqual(status, 200, payload)

    def tearDown(self) -> None:
        self.server.shutdown()
        self.server.server_close()
        self.server.service.close()
        self.tmp.cleanup()

    def test_notification_and_calendar_rows_use_real_sqlite_columns(self) -> None:
        row = self.server.service.appointment_store.create(
            role="ADMIN",
            student_name="TEST_HEADER_API_STUDENT",
            parent_name="TEST_HEADER_API_PARENT",
            appointment_date="2026-11-12",
            reference_code="TEST_HEADER_API_REF",
            amount=0,
            note="QA disposable fixture",
            created_by="TEST_HEADER_API",
        )

        for tab in (
            "Thông báo", "Sự kiện", "Xin nghỉ", "Hỗ trợ KH", "Lịch hẹn trễ",
            "Ghi danh mới", "Nhận KH", "Hợp đồng", "Hóa đơn", "Ghi danh",
            "Lớp sắp KT", "Bình luận", "HV hết hạn bảo lưu",
        ):
            status, payload = self.client.request("GET", "/api/notifications?tab=" + quote(tab))
            self.assertEqual(status, 200, (tab, payload))
            self.assertEqual(payload["data"]["tab"], tab)

        status, enrolled = self.client.request("GET", "/api/notifications?tab=" + quote("Ghi danh"))
        self.assertEqual(status, 200, enrolled)
        expected_enrollment = self.server.service.db.execute(
            "SELECT s.full_name FROM enrollments e JOIN students s ON s.id=e.student_id "
            "JOIN classes c ON c.id=e.class_id "
            "WHERE e.status='ENROLLED' ORDER BY e.id DESC LIMIT 1"
        ).fetchone()
        self.assertEqual(enrolled["data"]["items"][0]["title"], sanitize_customer_payload({"title": expected_enrollment[0]})["title"])
        self.assertEqual(enrolled["data"]["total"], self.server.service.db.execute(
            "SELECT COUNT(*) FROM enrollments WHERE status='ENROLLED'"
        ).fetchone()[0])

        status, payload = self.client.request("GET", "/api/notifications?tab=" + quote("Lịch hẹn trễ"))
        self.assertEqual(status, 200, payload)
        self.assertEqual(payload["data"]["items"][0]["title"], "TEST_HEADER_API_STUDENT")

        status, payload = self.client.request("GET", "/api/appointments-upcoming")
        self.assertEqual(status, 200, payload)
        self.assertEqual(payload["data"]["items"][0]["id"], row["id"])
        self.assertEqual(payload["data"]["items"][0]["name"], "TEST_HEADER_API_STUDENT")

    def test_notification_tab_validation_and_teacher_data_boundary(self) -> None:
        status, error = self.client.request("GET", "/api/notifications?tab=unknown")
        self.assertEqual(status, 400, error)
        branch = self.client.request("POST", "/api/branch-manager/branches", {
            "code": "HEADER-BOUNDARY", "name": "Header Boundary Center",
        })[1]["data"]
        status, teacher = self.client.request("POST", "/api/teachers", {
            "full_name": "Header Teacher", "username": "header_teacher", "email": "header-teacher@example.test",
            "password": "header-teacher-password", "branch_id": branch["id"],
        })
        self.assertEqual(status, 201, teacher)
        status, pending = self.client.request("POST", "/api/pending-enrollments", {
            "customer_name": "PRIVATE-HEADER-LEAD", "phone": "0901234567",
        })
        self.assertEqual(status, 201, pending)
        teacher_client = ApiClient(self.server)
        self.assertEqual(teacher_client.request("POST", "/api/auth/login", {
            "login": "header_teacher", "password": "header-teacher-password",
        })[0], 200)
        status, payload = teacher_client.request("GET", "/api/notifications?tab=Ghi%20danh%20m%E1%BB%9Bi")
        self.assertEqual(status, 200, payload)
        self.assertEqual(payload["data"]["items"], [])
        self.assertEqual(payload["data"]["total"], 0)

    def test_classroom_all_filter_and_profile_persist_on_disposable_db(self) -> None:
        status, payload = self.client.request("GET", "/api/classrooms?q=TEST_NO_MATCH&status=")
        self.assertEqual(status, 200, payload)
        self.assertEqual(payload["data"], [])
        status, payload = self.client.request("GET", "/api/classrooms?q=TEST_NO_MATCH&status=T%E1%BA%A5t%20c%E1%BA%A3")
        self.assertEqual(status, 200, payload)
        self.assertEqual(payload["data"], [])

        valid_png = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII="
        status, payload = self.client.request("POST", "/api/profile", {
            "fullname": "TEST_PROFILE_ADMIN",
            "nickname": "TEST EN",
            "dob": "2000-01-02",
            "gender": "F",
            "address": "TEST PROFILE ADDRESS",
            "skype": "test-skype",
            "facebook": "test-facebook",
            "zalo": "test-zalo",
            "note": "QA disposable fixture",
            "phone": "0900000002",
            "avatar_data": valid_png,
        })
        self.assertEqual(status, 200, payload)
        self.assertEqual(payload["data"]["full_name"], "TEST_PROFILE_ADMIN")
        self.assertEqual(payload["data"]["english_name"], "TEST EN")
        self.assertEqual(payload["data"]["phone"], "0900000002")
        self.assertEqual(payload["data"]["avatar_data"], valid_png)
        status, payload = self.client.request("GET", "/api/auth/me")
        self.assertEqual(status, 200, payload)
        self.assertEqual(payload["user"]["address"], "TEST PROFILE ADDRESS")
        self.assertEqual(payload["user"]["note"], "QA disposable fixture")
        self.assertEqual(payload["user"]["phone"], "0900000002")
        self.assertEqual(payload["user"]["avatar_data"], valid_png)

        status, payload = self.client.request("POST", "/api/profile", {
            "fullname": "TEST_PROFILE_ADMIN",
            "phone": "abc",
        })
        self.assertEqual(status, 400, payload)
        self.assertEqual(payload["error"]["code"], "VALIDATION_ERROR")

    def test_finance_bill_no_match_search_uses_bill_note_column(self) -> None:
        status, payload = self.client.request(
            "GET", "/api/finance/bills?q=TEST_NO_SUCH_BILL_20261111",
        )
        self.assertEqual(status, 200, payload)
        self.assertEqual(payload["data"], [])

        status, payload = self.client.request("POST", "/api/profile", {
            "fullname": "TEST_PROFILE_ADMIN",
            "phone": "0900000002",
            "avatar_data": "data:image/png;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==",
        })
        self.assertEqual(status, 400, payload)
        self.assertEqual(payload["error"]["code"], "VALIDATION_ERROR")

        status, payload = self.client.request("POST", "/api/profile", {
            "fullname": "TEST_PROFILE_ADMIN",
            "phone": "0900000002",
            "avatar_data": "data:image/svg+xml;base64,PHN2Zz4=",
        })
        self.assertEqual(status, 400, payload)
        self.assertEqual(payload["error"]["code"], "VALIDATION_ERROR")

    def test_teacher_report_class_scope_excludes_other_teacher(self) -> None:
        admin = self.client
        courses = admin.request("GET", "/api/courses")[1]["data"]
        teachers = admin.request("GET", "/api/teachers")[1]["data"]
        self.assertGreaterEqual(len(teachers), 1)
        teacher_a = teachers[0]["id"]
        teacher_b = self.server.service.db.execute(
            "SELECT id FROM users WHERE role='TEACHER' AND id<>? ORDER BY id LIMIT 1", (teacher_a,)
        ).fetchone()
        if teacher_b is None:
            cur = self.server.service.db.execute(
                "INSERT INTO users(username,email,full_name,password_hash,role) VALUES(?,?,?,?,?)",
                ("TEST_REPORT_TEACHER_B", "TEST_REPORT_TEACHER_B@example.test", "Test report teacher B", "x", "TEACHER"),
            )
            self.server.service.db.commit()
            teacher_b = (cur.lastrowid,)
        course_id = courses[0]["id"]
        db = self.server.service.db
        db.execute("INSERT INTO classes(course_id,code,teacher_id,status) VALUES(?,?,?,'OPEN')", (course_id, "TEST_REPORT_CLASS_A", teacher_a))
        db.execute("INSERT INTO classes(course_id,code,teacher_id,status) VALUES(?,?,?,'OPEN')", (course_id, "TEST_REPORT_CLASS_B", teacher_b[0]))
        db.commit()
        teacher = ApiClient(self.server)
        self.assertEqual(teacher.request("POST", "/api/auth/login", {"login": "teacher", "password": TEST_PASSWORD})[0], 200)
        status, payload = teacher.request("GET", "/api/report-engine?route=%2Freport%2Ftraining%2Fclass%2Fv2")
        self.assertEqual(status, 200, payload)
        codes = {row["code"] for row in payload["data"]["rows"]}
        self.assertIn("TEST_REPORT_CLASS_A", codes)
        self.assertNotIn("TEST_REPORT_CLASS_B", codes)

    def test_teacher_report_ui_adapter_class_scope_excludes_other_teacher(self) -> None:
        courses = self.client.request("GET", "/api/courses")[1]["data"]
        teachers = self.client.request("GET", "/api/teachers")[1]["data"]
        teacher_a = teachers[0]["id"]
        teacher_b = self.server.service.db.execute(
            "SELECT id FROM users WHERE role='TEACHER' AND id<>? ORDER BY id LIMIT 1", (teacher_a,)
        ).fetchone()
        if teacher_b is None:
            cur = self.server.service.db.execute(
                "INSERT INTO users(username,email,full_name,password_hash,role) VALUES(?,?,?,?,?)",
                ("TEST_REPORT_UI_TEACHER_B", "TEST_REPORT_UI_TEACHER_B@example.test", "Test report UI teacher B", "x", "TEACHER"),
            )
            self.server.service.db.commit()
            teacher_b = (cur.lastrowid,)
        db = self.server.service.db
        db.execute("INSERT INTO classes(course_id,code,teacher_id,status) VALUES(?,?,?,'OPEN')", (courses[0]["id"], "TEST_REPORT_UI_CLASS_A", teacher_a))
        db.execute("INSERT INTO classes(course_id,code,teacher_id,status) VALUES(?,?,?,'OPEN')", (courses[0]["id"], "TEST_REPORT_UI_CLASS_B", teacher_b[0]))
        db.commit()
        teacher = ApiClient(self.server)
        self.assertEqual(teacher.request("POST", "/api/auth/login", {"login": "teacher", "password": TEST_PASSWORD})[0], 200)
        status, payload = teacher.request("GET", "/api/reports/run?route=%2Freport%2Ftraining%2Fclass%2Fv2")
        self.assertEqual(status, 200, payload)
        self.assertNotIn("TEST_REPORT_UI_CLASS_B", json.dumps(payload, ensure_ascii=False))

    def test_teacher_report_adapter_denies_finance_route(self) -> None:
        teacher = ApiClient(self.server)
        self.assertEqual(teacher.request("POST", "/api/auth/login", {"login": "teacher", "password": TEST_PASSWORD})[0], 200)
        status, payload = teacher.request("GET", "/api/reports/run?route=%2Freport%2Ffinance%2Fdebt")
        self.assertEqual(status, 403, payload)
        self.assertEqual(payload["error"]["code"], "ROLE_FORBIDDEN")

    def test_training_reports_scope_teacher_rows_and_deny_student_report_access(self) -> None:
        db = self.server.service.db
        teacher_a = db.execute("SELECT id FROM users WHERE username='teacher'").fetchone()
        self.assertIsNotNone(teacher_a)
        teacher_b = db.execute(
            "INSERT INTO users(username,email,full_name,password_hash,role) VALUES(?,?,?,?,?)",
            ("TEST_SCOPE_TEACHER_B", "TEST_SCOPE_TEACHER_B@example.test", "TEST_SCOPE_TEACHER_B", "x", "TEACHER"),
        ).lastrowid
        course_id = db.execute("SELECT id FROM courses ORDER BY id LIMIT 1").fetchone()[0]
        admin_id = db.execute("SELECT id FROM users WHERE role='ADMIN' ORDER BY id LIMIT 1").fetchone()[0]
        class_a = db.execute(
            "INSERT INTO classes(course_id,code,teacher_id,status) VALUES(?,?,?,'OPEN')",
            (course_id, "TEST_SCOPE_CLASS_A", teacher_a[0]),
        ).lastrowid
        class_b = db.execute(
            "INSERT INTO classes(course_id,code,teacher_id,status) VALUES(?,?,?,'OPEN')",
            (course_id, "TEST_SCOPE_CLASS_B", teacher_b),
        ).lastrowid
        student_a = db.execute(
            "INSERT INTO students(student_code,full_name,email) VALUES(?,?,?)",
            ("TEST_SCOPE_STUDENT_A", "TEST_SCOPE_STUDENT_A", "TEST_SCOPE_STUDENT_A@example.test"),
        ).lastrowid
        student_b = db.execute(
            "INSERT INTO students(student_code,full_name,email) VALUES(?,?,?)",
            ("TEST_SCOPE_STUDENT_B", "TEST_SCOPE_STUDENT_B", "TEST_SCOPE_STUDENT_B@example.test"),
        ).lastrowid
        db.execute("INSERT INTO enrollments(class_id,student_id,status) VALUES(?,?, 'ENROLLED')", (class_a, student_a))
        db.execute("INSERT INTO enrollments(class_id,student_id,status) VALUES(?,?, 'ENROLLED')", (class_b, student_b))
        db.execute(
            "INSERT INTO evaluations(class_id,student_id,session_date,status,score,note,marked_by) VALUES(?,?,?,'PUBLISHED',?,?,?)",
            (class_a, student_a, "2026-12-08", 8, "TEST_SCOPE_OWN_NOTE", admin_id),
        )
        db.execute(
            "INSERT INTO attendance(class_id,student_id,session_date,status,marked_by) VALUES(?,?,?,'PRESENT',?)",
            (class_a, student_a, "2026-12-08", admin_id),
        )
        db.execute(
            "INSERT INTO evaluations(class_id,student_id,session_date,status,score,note,marked_by) VALUES(?,?,?,'PUBLISHED',?,?,?)",
            (class_b, student_b, "2026-12-08", 9, "TEST_SCOPE_NOTE", admin_id),
        )
        db.execute(
            "INSERT INTO attendance(class_id,student_id,session_date,status,marked_by) VALUES(?,?,?,'PRESENT',?)",
            (class_b, student_b, "2026-12-08", admin_id),
        )
        db.execute(
            "INSERT INTO attendance(class_id,student_id,session_date,status,marked_by) VALUES(?,?,?,'ABSENT',?)",
            (class_a, student_a, "2026-12-07", admin_id),
        )
        db.execute(
            "INSERT INTO attendance(class_id,student_id,session_date,status,marked_by) VALUES(?,?,?,'ABSENT',?)",
            (class_b, student_b, "2026-12-07", admin_id),
        )
        db.execute(
            "INSERT INTO homework(class_id,title,due_date,created_by) VALUES(?,?,?,?)",
            (class_b, "TEST_SCOPE_HOMEWORK", "2026-12-15", admin_id),
        )
        db.execute(
            "INSERT INTO timetable_sessions(class_id,session_date,start_time,end_time,teacher_id,status) VALUES(?,?,?,?,?,'SCHEDULED')",
            (class_a, "2026-12-08", "18:00", "19:00", teacher_a[0]),
        )
        db.execute(
            "INSERT INTO timetable_sessions(class_id,session_date,start_time,end_time,teacher_id,status) VALUES(?,?,?,?,?,'SCHEDULED')",
            (class_b, "2026-12-08", "18:00", "19:00", teacher_b),
        )
        db.execute(
            "INSERT INTO timetable_sessions(class_id,session_date,start_time,end_time,teacher_id,status) VALUES(?,?,?,?,?,'CANCELLED')",
            (class_a, "2026-12-09", "18:00", "19:00", teacher_a[0]),
        )
        db.execute(
            "INSERT INTO timetable_sessions(class_id,session_date,start_time,end_time,teacher_id,status) VALUES(?,?,?,?,?,'CANCELLED')",
            (class_b, "2026-12-09", "18:00", "19:00", teacher_b),
        )
        for class_id, suffix in ((class_a, "A"), (class_b, "B")):
            db.execute(
                "INSERT INTO finance_contracts(contract_code,class_id,created_date,created_by,total_amount,paid_amount,debt_amount,payment_status) VALUES(?,?,?,?,100,0,100,'PENDING')",
                (f"TEST_SCOPE_CONTRACT_{suffix}", class_id, "2026-12-08", admin_id),
            )
        db.execute(
            "INSERT INTO finance_reserves(reserve_code,student_name,reserve_date,amount_or_days,contract_code,course_name,created_by,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?)",
            ("TEST_SCOPE_RESERVE_A", "TEST_SCOPE_STUDENT_A", "2026-12-08", 1, "TEST_SCOPE_CONTRACT_A", "Test", "QA", "2026-12-08", "2026-12-08"),
        )
        db.execute(
            "INSERT INTO finance_reserves(reserve_code,student_name,reserve_date,amount_or_days,contract_code,course_name,created_by,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?)",
            ("TEST_SCOPE_RESERVE_B", "TEST_SCOPE_STUDENT_B", "2026-12-08", 1, "TEST_SCOPE_CONTRACT_B", "Test", "QA", "2026-12-08", "2026-12-08"),
        )
        test_id = db.execute(
            "INSERT INTO tests(class_id,name,test_date,max_score,status) VALUES(?,?,?,10,'OPEN')",
            (class_b, "TEST_SCOPE_TEST", "2026-12-08"),
        ).lastrowid
        db.execute(
            "INSERT INTO test_results(test_id,student_id,score,marked_by) VALUES(?,?,9,?)",
            (test_id, student_b, admin_id),
        )
        own_test_id = db.execute(
            "INSERT INTO tests(class_id,name,test_date,max_score,status) VALUES(?,?,?,10,'OPEN')",
            (class_a, "TEST_SCOPE_OWN_TEST", "2026-12-08"),
        ).lastrowid
        db.execute(
            "INSERT INTO test_results(test_id,student_id,score,marked_by) VALUES(?,?,8,?)",
            (own_test_id, student_a, admin_id),
        )
        db.commit()

        daily_route = "/report/training/daily_evaluation/index"
        daily_query = f"/api/reports/run?route={quote(daily_route, safe='')}&filter_3=TEST_SCOPE_CLASS_B"
        status, admin_daily = self.client.request("GET", daily_query)
        self.assertEqual(status, 200, admin_daily)
        self.assertEqual(len(admin_daily["data"]["rows"]), 1)
        teacher = ApiClient(self.server)
        self.assertEqual(teacher.request("POST", "/api/auth/login", {"login": "teacher", "password": TEST_PASSWORD})[0], 200)
        status, teacher_daily = teacher.request("GET", daily_query)
        self.assertEqual(status, 200, teacher_daily)
        self.assertEqual(teacher_daily["data"]["rows"], [], "teacher must not read another teacher's evaluation row count")
        own_daily_query = f"/api/reports/run?route={quote(daily_route, safe='')}&filter_3=TEST_SCOPE_CLASS_A"
        status, teacher_own_daily = teacher.request("GET", own_daily_query)
        self.assertEqual(status, 200, teacher_own_daily)
        self.assertEqual(len(teacher_own_daily["data"]["rows"]), 1)
        self.assertIn("TEST_SCOPE_STUDENT_A", json.dumps(teacher_own_daily, ensure_ascii=False))
        export_query = f"/api/reports/export?route={quote(daily_route, safe='')}&filter_3=TEST_SCOPE_CLASS_B"
        export_status, export_headers, export_body = teacher.request_raw("GET", export_query)
        self.assertEqual(export_status, 200, export_body)
        self.assertIn("text/csv", export_headers.get("Content-Type", ""))
        self.assertNotIn(b"TEST_SCOPE_STUDENT_B", export_body)

        attendance_query = "/api/reports/run?route=%2Freport%2Ftraining%2Fattendance&filter_2=TEST_SCOPE_CLASS_B"
        status, admin_attendance = self.client.request("GET", attendance_query)
        self.assertEqual(status, 200, admin_attendance)
        self.assertEqual(len(admin_attendance["data"]["rows"]), 1)
        status, teacher_attendance = teacher.request("GET", attendance_query)
        self.assertEqual(status, 200, teacher_attendance)
        self.assertEqual(teacher_attendance["data"]["rows"], [])
        own_attendance_query = "/api/reports/run?route=%2Freport%2Ftraining%2Fattendance&filter_2=TEST_SCOPE_CLASS_A"
        status, teacher_own_attendance = teacher.request("GET", own_attendance_query)
        self.assertEqual(status, 200, teacher_own_attendance)
        self.assertEqual(len(teacher_own_attendance["data"]["rows"]), 1)
        self.assertIn("TEST_SCOPE_STUDENT_A", json.dumps(teacher_own_attendance, ensure_ascii=False))

        test_query = "/api/reports/run?route=%2Freport%2Ftraining%2Ftest&filter_2=TEST_SCOPE_CLASS_B"
        status, admin_tests = self.client.request("GET", test_query)
        self.assertEqual(status, 200, admin_tests)
        self.assertIn("TEST_SCOPE_STUDENT_B", json.dumps(admin_tests, ensure_ascii=False))
        status, teacher_tests = teacher.request("GET", test_query)
        self.assertEqual(status, 200, teacher_tests)
        self.assertNotIn("TEST_SCOPE_STUDENT_B", json.dumps(teacher_tests, ensure_ascii=False))
        own_test_query = "/api/reports/run?route=%2Freport%2Ftraining%2Ftest&filter_2=TEST_SCOPE_CLASS_A"
        status, teacher_own_tests = teacher.request("GET", own_test_query)
        self.assertEqual(status, 200, teacher_own_tests)
        self.assertIn("TEST_SCOPE_STUDENT_A", json.dumps(teacher_own_tests, ensure_ascii=False))

        enrollment_route = "/report/training/register_learning"
        enrollment_query = f"/api/reports/run?route={quote(enrollment_route, safe='')}&nhap_ten_hoc_vien=TEST_SCOPE_STUDENT_B"
        status, admin_enrollment = self.client.request("GET", enrollment_query)
        self.assertEqual(status, 200, admin_enrollment)
        self.assertIn("TEST_SCOPE_STUDENT_B", json.dumps(admin_enrollment, ensure_ascii=False))
        status, teacher_enrollment = teacher.request("GET", enrollment_query)
        self.assertEqual(status, 200, teacher_enrollment)
        self.assertNotIn("TEST_SCOPE_STUDENT_B", json.dumps(teacher_enrollment, ensure_ascii=False))
        own_enrollment_query = f"/api/reports/run?route={quote(enrollment_route, safe='')}&nhap_ten_hoc_vien=TEST_SCOPE_STUDENT_A"
        status, teacher_own_enrollment = teacher.request("GET", own_enrollment_query)
        self.assertEqual(status, 200, teacher_own_enrollment)
        self.assertIn("TEST_SCOPE_STUDENT_A", json.dumps(teacher_own_enrollment, ensure_ascii=False))

        report_provider = self.server.service.report_engine_v2.provider
        def report_rows(
            entity: str,
            role: str = "TEACHER",
            extra_filters: dict[str, object] | None = None,
        ) -> list[dict[str, object]]:
            filters: dict[str, object] = {"_actor_role": role, "_actor_id": teacher_a[0]}
            filters.update(extra_filters or {})
            return list(report_provider.query_report(
                entity=entity,
                filters=filters,
            ))

        scoped_cases = (
            ("report_training_tuition_class_index", "TEST_SCOPE_CLASS_A", "TEST_SCOPE_CLASS_B"),
            ("report_training_homework_ratio_index", "TEST_SCOPE_STUDENT_A", "TEST_SCOPE_STUDENT_B"),
            ("report_training_attendance_center_index", "TEST_SCOPE_STUDENT_A", "TEST_SCOPE_STUDENT_B"),
            ("report_training_diligence_index", "TEST_SCOPE_CLASS_A", "TEST_SCOPE_CLASS_B"),
            ("report_training_schedule_index", "TEST_SCOPE_CLASS_A", "TEST_SCOPE_CLASS_B"),
            ("report_training_absent_classes", "TEST_SCOPE_CLASS_A", "TEST_SCOPE_CLASS_B"),
            ("report_training_top_notebook", "TEST_SCOPE_STUDENT_A", "TEST_SCOPE_STUDENT_B"),
            ("report_training_new_enrollment_index", "TEST_SCOPE_STUDENT_A", "TEST_SCOPE_STUDENT_B"),
            ("report_training_examination_month_index", "TEST_SCOPE_OWN_TEST", "TEST_SCOPE_TEST"),
            ("report_training_instead_teacher", "TEST_SCOPE_CLASS_A", "TEST_SCOPE_CLASS_B"),
            ("report_teacher_rest_learning", "TEST_SCOPE_STUDENT_A", "TEST_SCOPE_STUDENT_B"),
        )
        for entity, own_marker, other_marker in scoped_cases:
            with self.subTest(entity=entity):
                rows = report_rows(entity)
                serialized = json.dumps(rows, ensure_ascii=False)
                self.assertIn(own_marker, serialized)
                self.assertNotIn(other_marker, serialized)

        teacher_classes = report_rows("report_training_class_v2")
        all_classes = report_rows("report_training_class_v2", "ADMIN")
        course_name = db.execute("SELECT name FROM courses WHERE id=?", (course_id,)).fetchone()[0]
        teacher_course = next(row for row in teacher_classes if row["khoa_hoc"] == course_name)
        all_course = next(row for row in all_classes if row["khoa_hoc"] == course_name)
        self.assertLess(teacher_course["tong_so_lop"], all_course["tong_so_lop"])

        teacher_courses = report_rows("report_training_using_course_index")
        all_courses = report_rows("report_training_using_course_index", "ADMIN")
        teacher_course = next(row for row in teacher_courses if row["ten_chuong_trinh"] == course_name)
        all_course = next(row for row in all_courses if row["ten_chuong_trinh"] == course_name)
        self.assertLess(teacher_course["so_lop"], all_course["so_lop"])

        teacher_reserves = json.dumps(report_rows("report_training_reserve_training_index"), ensure_ascii=False)
        self.assertIn("TEST_SCOPE_STUDENT_A", teacher_reserves)
        self.assertNotIn("TEST_SCOPE_STUDENT_B", teacher_reserves)
        self.assertIn("TEST_SCOPE_STUDENT_B", json.dumps(report_rows("report_training_reserve_training_index", "ADMIN"), ensure_ascii=False))
        own_contract_search = json.dumps(report_rows(
            "report_training_reserve_training_index",
            extra_filters={"query": "TEST_SCOPE_CONTRACT_A"},
        ), ensure_ascii=False)
        self.assertIn("TEST_SCOPE_STUDENT_A", own_contract_search)
        self.assertNotIn("TEST_SCOPE_STUDENT_B", own_contract_search)
        admin_other_contract_search = json.dumps(report_rows(
            "report_training_reserve_training_index",
            role="ADMIN",
            extra_filters={"query": "TEST_SCOPE_CONTRACT_B"},
        ), ensure_ascii=False)
        self.assertIn("TEST_SCOPE_STUDENT_B", admin_other_contract_search)

        scoped_students = json.dumps(report_rows("report_training_student_training_v2"), ensure_ascii=False)
        self.assertIn("TEST_SCOPE_STUDENT_A", scoped_students)
        self.assertNotIn("TEST_SCOPE_STUDENT_B", scoped_students)

        db.execute("UPDATE students SET status='INACTIVE' WHERE id=?", (student_b,))
        db.commit()
        dropped_students = json.dumps(report_rows("report_training_student_drop_index"), ensure_ascii=False)
        self.assertNotIn("TEST_SCOPE_STUDENT_B", dropped_students)

        hours = json.dumps(report_rows("report_teacher_sth_index"), ensure_ascii=False)
        teacher_name = db.execute("SELECT full_name FROM users WHERE id=?", (teacher_a[0],)).fetchone()[0]
        self.assertIn(teacher_name, hours)
        self.assertNotIn("TEST_SCOPE_TEACHER_B", hours)

        for route in ("/report/training/tuition_class/index", "/report/training/reserve_training/index"):
            query = "?route=" + quote(route, safe="")
            with self.subTest(financial_route=route):
                self.assertEqual(teacher.request("GET", "/api/reports/run" + query)[0], 403)
                self.assertEqual(teacher.request("GET", "/api/reports/export" + query)[0], 403)

        student = ApiClient(self.server)
        self.assertEqual(student.request("POST", "/api/auth/login", {"login": "student", "password": TEST_PASSWORD})[0], 200)
        self.assertEqual(student.request("GET", "/api/reports/run?route=" + quote(daily_route, safe=""))[0], 403)
        self.assertEqual(student.request("GET", "/api/reports/export?route=" + quote(daily_route, safe=""))[0], 403)


if __name__ == "__main__":
    unittest.main()
