"""Focused timetable route evidence: matrix contract plus persistent service seam."""
from __future__ import annotations
import tempfile
import unittest
from pathlib import Path
import json
import subprocess
import textwrap

from app import AppError, CenterEduService


class TrainingTimetableLaneTests(unittest.TestCase):
    def test_matrix_frontend_contract_has_observed_columns_states_and_focus(self):
        source = (Path(__file__).parents[1] / "static/modules/training_routes.js").read_text(encoding="utf-8")
        for marker in ("timetableMatrix", "Phòng học Ca học", "Ma trận thời khóa biểu theo phòng học", "Đang tải dữ liệu…", "Không thể tải dữ liệu thời khóa biểu.", "Chưa có dữ liệu", "scope = 'col'", "scope = 'row'"):
            self.assertIn(marker, source)
        for action in ("timetable-edit", "timetable-students", "timetable-cancel", "window.timetableEditModal(id)", "window.timetableStudentsModal(id)", "window.timetableCancel(id)"):
            self.assertIn(action, source)

    def test_timetable_controls_have_query_wiring_and_nonempty_only(self):
        source = (Path(__file__).parents[1] / "static/modules/training_routes.js").read_text(encoding="utf-8")
        for marker in (
            "timetableQueryFromControls", "data-filter-key", "queryKey: 'teacher'",
            "queryKey: 'course'", "queryKey: 'class_code'",
            "selectedValues('room')", "/api/timetable${query ?",
            "else if (value) {\n      filters[key] = value;\n    }",
        ):
            self.assertIn(marker, source)
        self.assertIn("localOnly: true, name: 'week'", source)
        self.assertIn("multiple: true, localOnly: true, name: 'day'", source)
        self.assertIn("multiple: true, localOnly: true, name: 'room'", source)
        self.assertIn("options: ['Chọn thứ', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7', 'Chủ nhật']", source)
        self.assertIn("localOnly: true, name: 'time_from'", source)
        observed_filters = source.split("const OBSERVED_FILTERS", 1)[1]
        timetable_filters = observed_filters.split("'/training/timetable': [", 1)[1].split("\n  ],", 1)[0]
        self.assertEqual(timetable_filters.count("{ kind:"), 9)
        self.assertNotIn("queryKey: 'week'", source)
        self.assertNotIn("queryKey: 'day'", source)

    def test_timetable_projection_preserves_room_identity_and_scaffolds_week_without_sessions(self):
        source = Path(__file__).parents[1] / "static/modules/training_routes.js"
        script = textwrap.dedent(f"""
            import {{ timetableRoomHeaders, timetableActualRooms, timetableWeekGrid, timetableCsv }} from {json.dumps(source.as_uri())};
            if (timetableActualRooms([], []).length !== 0) process.exit(5);
            const actual = timetableActualRooms([{{id: 10, code: 'A-10', name: 'Phòng A'}}, {{id: 11, code: 'A-11', name: 'Phòng A'}}], [{{classroom_id: 10, room: 'Phòng A'}}, {{classroom_id: 11, room: 'Phòng A'}}, {{room: 'Phòng B'}}, {{room: ''}}]);
            if (JSON.stringify(actual.map(room => [room.id, room.key, room.name, room.legacy, room.unassigned])) !== JSON.stringify([
              ['10', 'classroom:10', 'Phòng A', false, false], ['11', 'classroom:11', 'Phòng A', false, false],
              [null, 'legacy:Phòng B', 'Phòng B', true, false], [null, 'unassigned', '', false, true],
            ])) process.exit(6);
            if (actual[0].code !== 'A-10' || actual[1].code !== 'A-11') process.exit(7);
            const headers = timetableRoomHeaders([
              ['session_date', 'Ngày'], ['room_session', 'Phòng học Ca học'],
              ['a', 'A01'], ['sky-1', 'phòng học Sky, giáo viên Hà Anh'],
              ['sky-2', 'phòng học Sky, giáo viên Hà Anh'], ['a-2', 'A01'],
              ['outside', 'Phòng ngoài'],
            ]);
            const expected = ['A01', 'phòng học Sky, giáo viên Hà Anh', 'phòng học Sky, giáo viên Hà Anh', 'A01', 'Phòng ngoài'];
            if (JSON.stringify(headers) !== JSON.stringify(expected)) process.exit(1);
            const week = timetableWeekGrid([{{ session_date: '2026-11-03', start_time: '18:30', end_time: '20:00', room: 'Room A1', class_code: 'ENG-FND-01' }}], '2026-11-02');
            if (week.length !== 7 || week[1].date !== '2026-11-03' || week[1].slots[0] !== '18:30 - 20:00' || week[1].sessions.length !== 1) process.exit(2);
            if (week.filter(day => !day.sessions.length).length !== 6 || week[0].slots.length !== 1 || week[0].slots[0] !== '') process.exit(3);
            const csv = timetableCsv(week[1].sessions);
            if (!csv.includes('ENG-FND-01') || csv.includes('2026-11-02')) process.exit(4);
        """)
        result = subprocess.run(["node", "--input-type=module", "-e", script], capture_output=True, text=True)
        self.assertEqual(result.returncode, 0, result.stderr)

    def test_persisted_create_update_cancel_and_restart(self):
        with tempfile.TemporaryDirectory(prefix="timetable-lane-") as root:
            path = Path(root) / "center.sqlite3"
            service = CenterEduService(path)
            try:
                admin = service.db.execute("SELECT * FROM users WHERE username='admin'").fetchone()
                course = service.db.execute("SELECT id FROM courses ORDER BY id LIMIT 1").fetchone()
                created = service.create_class_workflow(admin, {"course_id": course["id"], "code": "TT-LANE", "name": "Lớp thời khóa biểu", "sessions": []})
                class_id = created["class"]["id"]
                row = service.add_timetable(admin, {"class_id": class_id, "session_date": "2026-11-04", "start_time": "18:30", "end_time": "20:00", "room": "A01"})
                self.assertEqual(row["room"], "A01")
                with self.assertRaises(AppError) as duplicate:
                    service.add_timetable(admin, {"class_id": class_id, "session_date": "2026-11-04", "start_time": "18:30", "end_time": "20:00", "room": "A02"})
                self.assertEqual(duplicate.exception.code, "DUPLICATE_TIMETABLE")
                updated = service.update_timetable(admin, row["id"], {"room": "A02", "end_time": "20:15"})
                self.assertEqual((updated["room"], updated["end_time"]), ("A02", "20:15"))
                cancelled = service.cancel_timetable(admin, row["id"])
                self.assertEqual(cancelled["status"], "CANCELLED")
            finally:
                service.close()
            reopened = CenterEduService(path)
            try:
                stored = reopened.db.execute("SELECT room,status FROM timetable_sessions WHERE class_id=?", (class_id,)).fetchone()
                self.assertEqual(dict(stored), {"room": "A02", "status": "CANCELLED"})
            finally:
                reopened.close()

    def test_timetable_teacher_reassignment_checks_permission_target_and_conflict(self):
        with tempfile.TemporaryDirectory(prefix="timetable-teacher-edit-") as root:
            service = CenterEduService(Path(root) / "center.sqlite3")
            try:
                admin = service.db.execute("SELECT * FROM users WHERE username='admin'").fetchone()
                course_id = service.db.execute("SELECT id FROM courses ORDER BY id LIMIT 1").fetchone()[0]

                def add_user(username, role, permissions=()):
                    cursor = service.db.execute(
                        "INSERT INTO users(username,email,full_name,password_hash,role,permissions_json,active) VALUES(?,?,?,?,?,?,1)",
                        (username, f"{username}@example.test", username, "unused-test-hash", role,
                         json.dumps(list(permissions), ensure_ascii=False)),
                    )
                    service.db.commit()
                    return service.db.execute("SELECT * FROM users WHERE id=?", (cursor.lastrowid,)).fetchone()

                teacher_a = add_user("qa_timetable_teacher_a", "TEACHER")
                teacher_b = add_user("qa_timetable_teacher_b", "TEACHER")
                teacher_c = add_user("qa_timetable_teacher_c", "TEACHER")
                teacher_foreign = add_user("qa_timetable_teacher_foreign", "TEACHER")
                trainer = add_user("qa_timetable_trainer", "STAFF", ("Quản lý đào tạo",))
                sale = add_user("qa_timetable_sale", "STAFF", ("Nhân viên sale",))
                service.db.execute("INSERT OR IGNORE INTO bm_tenants(id,name,status) VALUES(2,'QA foreign tenant','active')")
                foreign_branch = service.db.execute(
                    "INSERT INTO bm_branches(tenant_id,code,name,status) VALUES(2,'QA-FOREIGN','QA foreign branch','active')"
                ).lastrowid
                service.db.execute(
                    "INSERT INTO bm_entity_scopes(entity,entity_id,tenant_id,branch_id) VALUES('teacher',?,?,?)",
                    (teacher_foreign["id"], 2, foreign_branch),
                )
                service.db.commit()
                occupied_class = service.create_class_workflow(admin, {
                    "course_id": course_id, "code": "TT-TEACHER-OCCUPIED", "teacher_id": teacher_a["id"],
                })["class"]
                target_class = service.create_class_workflow(admin, {
                    "course_id": course_id, "code": "TT-TEACHER-TARGET",
                })["class"]
                owned_class = service.create_class_workflow(admin, {
                    "course_id": course_id, "code": "TT-TEACHER-OWNED", "teacher_id": teacher_c["id"],
                })["class"]
                occupied = service.add_timetable(admin, {
                    "class_id": occupied_class["id"], "session_date": "2027-01-05",
                    "start_time": "18:00", "end_time": "19:00", "room": "Teacher conflict room",
                })
                target = service.add_timetable(admin, {
                    "class_id": target_class["id"], "session_date": "2027-01-05",
                    "start_time": "18:00", "end_time": "19:00", "room": "Target room",
                })
                owned = service.add_timetable(admin, {
                    "class_id": owned_class["id"], "session_date": "2027-01-06",
                    "start_time": "18:00", "end_time": "19:00", "room": "Owned room",
                })

                with self.assertRaises(AppError) as conflict:
                    service.update_timetable(admin, target["id"], {"teacher_id": teacher_a["id"]})
                self.assertEqual(conflict.exception.code, "TEACHER_SCHEDULE_CONFLICT")
                self.assertIsNone(service.db.execute(
                    "SELECT teacher_id FROM timetable_sessions WHERE id=?", (target["id"],)
                ).fetchone()["teacher_id"])

                assigned = service.update_timetable(trainer, target["id"], {"teacher_id": teacher_b["id"]})
                self.assertEqual(assigned["teacher_id"], teacher_b["id"])
                unchanged = service.update_timetable(trainer, target["id"], {"room": "Target room 2"})
                self.assertEqual(unchanged["teacher_id"], teacher_b["id"])
                cleared = service.update_timetable(trainer, target["id"], {"teacher_id": ""})
                self.assertIsNone(cleared["teacher_id"])

                with self.assertRaises(AppError) as unprivileged_staff:
                    service.update_timetable(sale, target["id"], {"teacher_id": teacher_b["id"]})
                self.assertEqual(unprivileged_staff.exception.status, 403)
                with self.assertRaises(AppError) as teacher_reassignment:
                    service.update_timetable(teacher_c, owned["id"], {"teacher_id": teacher_b["id"]})
                self.assertEqual(teacher_reassignment.exception.status, 403)

                assigned_again = service.update_timetable(admin, target["id"], {"teacher_id": teacher_b["id"]})
                self.assertEqual(assigned_again["teacher_id"], teacher_b["id"])
                service.db.execute("UPDATE users SET active=0 WHERE id=?", (teacher_b["id"],))
                service.db.commit()
                retained_inactive = service.update_timetable(admin, target["id"], {"teacher_id": teacher_b["id"]})
                self.assertEqual(retained_inactive["teacher_id"], teacher_b["id"], "an unchanged inactive historical teacher remains editable")
                with self.assertRaises(AppError) as inactive_new_teacher:
                    service.update_timetable(admin, owned["id"], {"teacher_id": teacher_b["id"]})
                self.assertEqual(inactive_new_teacher.exception.code, "TEACHER_NOT_FOUND")
                with self.assertRaises(AppError) as invalid_teacher:
                    service.update_timetable(admin, owned["id"], {"teacher_id": 999999})
                self.assertEqual(invalid_teacher.exception.code, "TEACHER_NOT_FOUND")
                with self.assertRaises(AppError) as foreign_tenant:
                    service.update_timetable(admin, owned["id"], {"teacher_id": teacher_foreign["id"]})
                self.assertEqual(foreign_tenant.exception.code, "TEACHER_NOT_FOUND")
            finally:
                service.close()

    def test_multiple_teacher_intervals_persist_scope_reads_and_reschedule(self):
        with tempfile.TemporaryDirectory(prefix="timetable-multi-teacher-") as root:
            path = Path(root) / "center.sqlite3"
            service = CenterEduService(path)
            try:
                admin = service.db.execute("SELECT * FROM users WHERE username='admin'").fetchone()
                course_id = service.db.execute("SELECT id FROM courses ORDER BY id LIMIT 1").fetchone()[0]

                def add_teacher(username):
                    cursor = service.db.execute(
                        "INSERT INTO users(username,email,full_name,password_hash,role,active) VALUES(?,?,?,?, 'TEACHER',1)",
                        (username, f"{username}@example.test", username, "unused-test-hash"),
                    )
                    return service.db.execute("SELECT * FROM users WHERE id=?", (cursor.lastrowid,)).fetchone()

                teacher_one = add_teacher("qa_multi_teacher_one")
                teacher_two = add_teacher("qa_multi_teacher_two")
                assistant = add_teacher("qa_multi_teacher_assistant")
                unassigned = add_teacher("qa_multi_teacher_unassigned")
                classroom = service.create_class_workflow(admin, {
                    "course_id": course_id, "code": "TT-MULTI-TEACHER", "name": "Lớp nhiều giáo viên",
                    "teacher_id": teacher_one["id"], "sessions": [],
                })["class"]
                session = service.add_timetable(admin, {
                    "class_id": classroom["id"], "session_date": "2027-01-05",
                    "start_time": "18:00", "end_time": "20:00", "room": "Multi room A",
                    "teacher_assignments": [
                        {"teacher_id": teacher_one["id"], "assignment_type": "PRIMARY", "start_time": "18:00", "end_time": "19:00", "note": "Dạy phần mở đầu"},
                        {"teacher_id": teacher_two["id"], "assignment_type": "PRIMARY", "start_time": "19:00", "end_time": "20:00", "note": "Dạy phần luyện tập"},
                        {"teacher_id": assistant["id"], "assignment_type": "ASSISTANT", "start_time": "18:30", "end_time": "19:30", "note": "Hỗ trợ lớp"},
                    ],
                    "note": "Ghi chú chung của buổi",
                })
                self.assertEqual(len(session["teacher_assignments"]), 3)
                self.assertEqual(session["teacher_assignments"][1]["note"], "Dạy phần luyện tập")
                self.assertEqual(session["note"], "Ghi chú chung của buổi")

                student_cursor = service.db.execute(
                    "INSERT INTO students(student_code,full_name,email,status) VALUES('TT-MULTI-STU','Học viên QA','multi-student@example.test','ACTIVE')"
                )
                student_id = int(student_cursor.lastrowid)
                service.db.execute(
                    "INSERT INTO enrollments(class_id,student_id,status,start_date) VALUES(?,?,'ENROLLED','2027-01-05')",
                    (classroom["id"], student_id),
                )
                service.db.execute(
                    "INSERT INTO attendance(class_id,student_id,session_date,status,marked_by) VALUES(?,?,?,'PRESENT',?)",
                    (classroom["id"], student_id, "2027-01-05", admin["id"]),
                )
                test_id = service.db.execute(
                    "INSERT INTO tests(class_id,name,test_date,max_score,status) VALUES(?,?,?,10,'OPEN')",
                    (classroom["id"], "Kiểm tra QA", "2027-01-05"),
                ).lastrowid
                service.db.execute(
                    "INSERT INTO evaluations(class_id,student_id,session_date,status,score,marked_by) VALUES(?,?,?,'PUBLISHED',9,?)",
                    (classroom["id"], student_id, "2027-01-05", admin["id"]),
                )
                service.db.execute(
                    "INSERT INTO homework(class_id,title,due_date,status,created_by) VALUES(?,?,?,'OPEN',?)",
                    (classroom["id"], "Bài tập QA", "2027-01-06", admin["id"]),
                )
                service.db.commit()

                teacher_two_rows = service.timetable(teacher_two)
                self.assertEqual([row["id"] for row in teacher_two_rows], [session["id"]])
                self.assertEqual(service.timetable_detail(teacher_two, session["id"])["teacher_assignments"], session["teacher_assignments"])
                self.assertEqual(len(service.class_sessions(teacher_two, classroom["id"])), 1)
                self.assertEqual([row["id"] for row in service.classes(teacher_two)], [classroom["id"]])
                self.assertEqual([row["id"] for row in service.students(teacher_two)], [student_id])
                self.assertEqual(len(service.attendance(teacher_two, class_id=classroom["id"])), 1)
                self.assertEqual(len(service.tests(teacher_two)), 1)
                self.assertEqual(service.test_results(teacher_two, test_id)["test"]["id"], test_id)
                self.assertEqual(len(service.evaluations(teacher_two)), 1)
                self.assertEqual(len(service.homework(teacher_two)), 1)
                self.assertEqual(len(service.homework_sessions(teacher_two, classroom["id"])), 1)
                self.assertEqual(len(service.report_attendance(teacher_two)), 1)
                with self.assertRaises(AppError) as unassigned_class:
                    service.class_detail(classroom["id"], unassigned)
                self.assertEqual(unassigned_class.exception.status, 403)
                with self.assertRaises(AppError) as unassigned_session:
                    service.timetable_detail(unassigned, session["id"])
                self.assertEqual(unassigned_session.exception.status, 403)

                other_class = service.create_class_workflow(admin, {
                    "course_id": course_id, "code": "TT-MULTI-OTHER", "name": "Lớp khác", "sessions": [],
                })["class"]
                nonoverlap = service.add_timetable(admin, {
                    "class_id": other_class["id"], "session_date": "2027-01-05",
                    "start_time": "18:00", "end_time": "21:00", "room": "Multi room B",
                    "teacher_assignments": [{"teacher_id": teacher_two["id"], "start_time": "20:00", "end_time": "21:00"}],
                })
                self.assertEqual(nonoverlap["teacher_assignments"][0]["start_time"], "20:00")
                with self.assertRaises(AppError) as interval_conflict:
                    service.add_timetable(admin, {
                        "class_id": service.create_class_workflow(admin, {
                            "course_id": course_id, "code": "TT-MULTI-CONFLICT", "sessions": [],
                        })["class"]["id"],
                        "session_date": "2027-01-05", "start_time": "18:00", "end_time": "21:00", "room": "Multi room C",
                        "teacher_assignments": [{"teacher_id": teacher_two["id"], "start_time": "19:30", "end_time": "20:30"}],
                    })
                self.assertEqual(interval_conflict.exception.code, "TEACHER_SCHEDULE_CONFLICT")

                changed_assignments = [
                    {"teacher_id": teacher_one["id"], "assignment_type": "PRIMARY", "start_time": "18:00", "end_time": "19:00", "note": "Đã cập nhật"},
                    {"teacher_id": teacher_two["id"], "assignment_type": "PRIMARY", "start_time": "19:00", "end_time": "20:00", "note": "Đã cập nhật"},
                    {"teacher_id": assistant["id"], "assignment_type": "ASSISTANT", "start_time": "18:30", "end_time": "19:30", "note": "Đã cập nhật"},
                ]
                changed = service.update_timetable(admin, session["id"], {"teacher_assignments": changed_assignments})
                self.assertEqual([item["note"] for item in changed["teacher_assignments"]], ["Đã cập nhật"] * 3)
                moved = service.reschedule_timetable(admin, session["id"], {"session_date": "2027-01-07"})
                self.assertEqual(moved["replacement"]["teacher_assignments"], changed["teacher_assignments"])
                self.assertEqual(moved["cancelled"]["teacher_assignments"], changed["teacher_assignments"])
            finally:
                service.close()

            reopened = CenterEduService(path)
            try:
                stored = reopened.timetable_detail(
                    reopened.db.execute("SELECT * FROM users WHERE username='admin'").fetchone(), moved["replacement"]["id"],
                )
                self.assertEqual(
                    [{key: item[key] for key in ("teacher_id", "assignment_type", "start_time", "end_time", "note")}
                     for item in stored["teacher_assignments"]],
                    changed_assignments,
                )
            finally:
                reopened.close()

    def test_validation_and_atomicity(self):
        with tempfile.TemporaryDirectory(prefix="timetable-invalid-") as root:
            service = CenterEduService(Path(root) / "center.sqlite3")
            try:
                admin = service.db.execute("SELECT * FROM users WHERE username='admin'").fetchone()
                course = service.db.execute("SELECT id FROM courses ORDER BY id LIMIT 1").fetchone()
                created = service.create_class_workflow(admin, {"course_id": course["id"], "code": "TT-INVALID", "sessions": []})
                with self.assertRaises(AppError):
                    service.add_timetable(admin, {"class_id": created["class"]["id"], "session_date": "2026-11-05", "start_time": "21:00", "end_time": "20:00"})
                self.assertEqual(service.db.execute("SELECT COUNT(*) FROM timetable_sessions WHERE class_id=?", (created["class"]["id"],)).fetchone()[0], 0)
            finally:
                service.close()

    def test_duplicate_room_names_remain_distinct_across_create_edit_filter_and_move(self):
        with tempfile.TemporaryDirectory(prefix="timetable-room-identity-") as root:
            service = CenterEduService(Path(root) / "center.sqlite3")
            try:
                admin = service.db.execute("SELECT * FROM users WHERE username='admin'").fetchone()
                rooms = [
                    service.add_classroom(admin, {"code": "ROOM-A", "name": "Studio trùng tên"}),
                    service.add_classroom(admin, {"code": "ROOM-B", "name": "Studio trùng tên"}),
                ]
                self.assertNotEqual(rooms[0]["id"], rooms[1]["id"])
                course_id = service.db.execute("SELECT id FROM courses ORDER BY id LIMIT 1").fetchone()[0]
                service.db.execute("UPDATE courses SET sessions_count=2 WHERE id=?", (course_id,))
                service.db.commit()

                def create(code, room_id):
                    return service.create_class_workflow(admin, {
                        "course_id": course_id, "code": code, "name": code,
                        "start_date": "2027-01-04", "sessions": [],
                        "weekly_slots": [
                            {"weekday": 1, "start_time": "18:00", "end_time": "19:30", "classroom_id": room_id},
                            {"weekday": 3, "start_time": "18:00", "end_time": "19:30", "classroom_id": room_id},
                        ],
                    })

                first = create("ROOM-IDENTITY-A", rooms[0]["id"])
                second = create("ROOM-IDENTITY-B", rooms[1]["id"])
                first_sessions = service.class_sessions(admin, first["class"]["id"])
                second_sessions = service.class_sessions(admin, second["class"]["id"])
                self.assertEqual({row["classroom_id"] for row in first_sessions}, {rooms[0]["id"]})
                self.assertEqual({row["classroom_id"] for row in second_sessions}, {rooms[1]["id"]})
                self.assertEqual({row["room"] for row in first_sessions + second_sessions}, {"Studio trùng tên"})
                filtered = service.timetable(admin, classroom_id=str(rooms[1]["id"]))
                self.assertTrue(filtered)
                self.assertEqual({row["classroom_id"] for row in filtered}, {rooms[1]["id"]})

                before_count = service.db.execute("SELECT COUNT(*) FROM classes").fetchone()[0]
                with self.assertRaises(AppError) as occupied:
                    create("ROOM-IDENTITY-C", rooms[0]["id"])
                self.assertEqual(occupied.exception.code, "ROOM_SCHEDULE_CONFLICT")
                self.assertEqual(service.db.execute("SELECT COUNT(*) FROM classes").fetchone()[0], before_count)

                with self.assertRaises(AppError) as edit_conflict:
                    service.update_timetable(admin, second_sessions[0]["id"], {"classroom_id": rooms[0]["id"]})
                self.assertEqual(edit_conflict.exception.code, "ROOM_SCHEDULE_CONFLICT")
                unchanged = service.db.execute("SELECT classroom_id FROM timetable_sessions WHERE id=?", (second_sessions[0]["id"],)).fetchone()
                self.assertEqual(unchanged["classroom_id"], rooms[1]["id"])

                moved = service.reschedule_timetable(admin, second_sessions[0]["id"], {"session_date": "2027-01-05"})
                self.assertEqual(moved["replacement"]["classroom_id"], rooms[1]["id"])
                with self.assertRaises(AppError) as in_use:
                    service.delete_classroom(admin, rooms[1]["id"])
                self.assertEqual(in_use.exception.code, "CLASSROOM_IN_USE")
            finally:
                service.close()

    def test_legacy_room_name_survives_additive_classroom_id_migration(self):
        with tempfile.TemporaryDirectory(prefix="timetable-room-migration-") as root:
            path = Path(root) / "legacy.sqlite3"
            service = CenterEduService(path)
            try:
                admin = service.db.execute("SELECT * FROM users WHERE username='admin'").fetchone()
                course_id = service.db.execute("SELECT id FROM courses ORDER BY id LIMIT 1").fetchone()[0]
                created = service.create_class_workflow(admin, {
                    "course_id": course_id, "code": "ROOM-LEGACY", "sessions": [],
                })
                legacy = service.add_timetable(admin, {
                    "class_id": created["class"]["id"], "session_date": "2027-01-04",
                    "start_time": "09:00", "end_time": "10:00", "room": "Phòng legacy",
                })
                service.db.execute("DROP INDEX timetable_sessions_classroom_id_idx")
                service.db.execute("ALTER TABLE timetable_sessions DROP COLUMN classroom_id")
                service.db.execute("ALTER TABLE timetable_sessions DROP COLUMN assistant_teacher_id")
                service.db.commit()
            finally:
                service.close()
            reopened = CenterEduService(path)
            try:
                columns = {row[1] for row in reopened.db.execute("PRAGMA table_info(timetable_sessions)")}
                self.assertIn("classroom_id", columns)
                self.assertIn("assistant_teacher_id", columns)
                row = reopened.db.execute("SELECT id,classroom_id,room FROM timetable_sessions WHERE id=?", (legacy["id"],)).fetchone()
                self.assertEqual(dict(row), {"id": legacy["id"], "classroom_id": None, "room": "Phòng legacy"})
                self.assertEqual(reopened.db.execute("PRAGMA integrity_check").fetchone()[0], "ok")
                self.assertEqual(reopened.db.execute("PRAGMA foreign_key_check").fetchall(), [])
            finally:
                reopened.close()


if __name__ == "__main__":
    unittest.main()
