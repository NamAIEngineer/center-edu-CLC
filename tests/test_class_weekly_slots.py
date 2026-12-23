"""Two-day class recurrence and atomic edits of future timetable rows."""
from __future__ import annotations

import datetime as dt
import tempfile
import unittest
from pathlib import Path

from app import AppError, CenterEduService, password_hash, weekly_session_dates


def two_slots(first=1, second=3):
    return [
        {"weekday": first, "start_time": "18:00", "end_time": "19:30", "room": "QA-ROOM-A"},
        {"weekday": second, "start_time": "19:00", "end_time": "20:30", "room": "QA-ROOM-B"},
    ]


def vietnam_today():
    return dt.datetime.now(dt.timezone(dt.timedelta(hours=7))).date()


class ClassWeeklySlotsTests(unittest.TestCase):
    def setUp(self):
        self.root = tempfile.TemporaryDirectory(prefix="class-weekly-slots-")
        self.path = Path(self.root.name) / "test.sqlite3"
        self.service = CenterEduService(self.path)
        self.admin = self.service.user_by_login("admin")
        self.course_id = self.service.db.execute("SELECT id FROM courses ORDER BY id LIMIT 1").fetchone()[0]
        self.service.db.execute("UPDATE courses SET sessions_count=8 WHERE id=?", (self.course_id,))
        self.service.db.commit()

    def tearDown(self):
        self.service.close()
        self.root.cleanup()

    def create(self, code="QA-SLOTS", start=None, slots=None, students=None):
        start = start or (vietnam_today() + dt.timedelta(days=14)).isoformat()
        return self.service.create_class_workflow(self.admin, {
            "course_id": self.course_id, "code": code, "name": code,
            "start_date": start, "weekly_slots": slots or two_slots(),
            "sessions": [], "student_ids": students or [],
        })

    def test_create_uses_each_weekdays_time_and_room_and_survives_restart(self):
        start = (vietnam_today() + dt.timedelta(days=14)).isoformat()
        created = self.create(start=start)
        dates = weekly_session_dates(start, [1, 3], 8)
        self.assertEqual([row["session_date"] for row in created["sessions"]], dates)
        self.assertEqual([row["session_number"] for row in created["sessions"]], list(range(1, 9)))
        self.assertEqual(created["class"]["end_date"], dates[-1])
        self.assertEqual(created["class"]["schedule"], "1,3")
        for row in created["sessions"]:
            expected = two_slots()[0 if dt.date.fromisoformat(row["session_date"]).isoweekday() == 1 else 1]
            self.assertEqual((row["start_time"], row["end_time"], row["room"]),
                             (expected["start_time"], expected["end_time"], expected["room"]))
        self.service.close()
        self.service = CenterEduService(self.path)
        admin = self.service.user_by_login("admin")
        self.assertEqual(len(self.service.class_sessions(admin, created["class"]["id"])), 8)

    def test_invalid_slots_and_explicit_sessions_are_atomic(self):
        before = self.service.db.execute("SELECT COUNT(*) FROM classes").fetchone()[0]
        bad = [two_slots(1, 1), two_slots()[:1],
               [{**two_slots()[0], "end_time": "17:00"}, two_slots()[1]],
               [{**two_slots()[0], "weekday": True}, two_slots()[1]],
               [{**two_slots()[0], "teacher_id": self.admin["id"]}, two_slots()[1]],
               [{**two_slots()[0], "teacher_id": 1.5}, two_slots()[1]],
               [{**two_slots()[0], "session_slot_id": 1.5}, two_slots()[1]]]
        for index, slots in enumerate(bad):
            with self.subTest(index=index), self.assertRaises(AppError):
                self.create(code=f"INVALID-{index}", slots=slots)
        with self.assertRaises(AppError):
            self.service.create_class_workflow(self.admin, {
                "course_id": self.course_id, "code": "MIXED-SCHEDULE", "start_date": "2027-01-01",
                "weekly_slots": two_slots(), "sessions": [{"session_date": "2027-01-02", "start_time": "18:00", "end_time": "19:30"}],
            })
        self.assertEqual(self.service.db.execute("SELECT COUNT(*) FROM classes").fetchone()[0], before)

    def test_two_weekly_slots_keep_distinct_teachers_and_scope_teacher_reads(self):
        teachers = self.service.db.execute(
            "SELECT * FROM users WHERE role='TEACHER' AND active=1 ORDER BY id LIMIT 3"
        ).fetchall()
        while len(teachers) < 3:
            self.service.db.execute(
                "INSERT INTO users(username,email,full_name,password_hash,role) VALUES(?,?,?,?,?)",
                (f"qa_weekly_slot_teacher_{len(teachers)}", f"qa-weekly-slot-teacher-{len(teachers)}@example.test", "QA weekly-slot teacher",
                 password_hash("disposable-test-only"), "TEACHER"),
            )
            self.service.db.commit()
            teachers = self.service.db.execute(
                "SELECT * FROM users WHERE role='TEACHER' AND active=1 ORDER BY id LIMIT 3"
            ).fetchall()
        self.assertEqual(len(teachers), 3)
        primary, per_session, assistant = teachers
        student_id = self.service.db.execute(
            "SELECT id FROM students WHERE status='ACTIVE' ORDER BY id LIMIT 1"
        ).fetchone()[0]
        start = (vietnam_today() + dt.timedelta(days=21)).isoformat()
        slots = two_slots()
        slots[0]["teacher_id"] = primary["id"]
        slots[0]["assistant_teacher_id"] = assistant["id"]
        slots[1]["teacher_id"] = per_session["id"]
        created = self.service.create_class_workflow(self.admin, {
            "course_id": self.course_id, "code": "QA-PER-SESSION-TEACHERS", "name": "QA per-session teachers",
            "start_date": start, "teacher_id": primary["id"], "weekly_slots": slots,
            "sessions": [], "student_ids": [student_id],
        })
        class_id = created["class"]["id"]
        sessions = self.service.class_sessions(self.admin, class_id)
        self.assertEqual({row["teacher_id"] for row in sessions if row["session_date"]},
                         {primary["id"], per_session["id"]})
        self.assertTrue(all(row["teacher"] for row in sessions))
        self.assertTrue(all(row["assistant_teacher_id"] == assistant["id"] and row["assistant_teacher"]
                            for row in sessions if dt.date.fromisoformat(row["session_date"]).isoweekday() == 1))
        self.assertTrue(all(row["assistant_teacher_id"] is None
                            for row in sessions if dt.date.fromisoformat(row["session_date"]).isoweekday() == 3))

        updated_slots = [dict(slots[0], teacher_id=per_session["id"]), dict(slots[1], teacher_id=primary["id"])]
        updated = self.service.update_class_schedule(self.admin, class_id, {
            "version": created["class"]["version"], "effective_from": start,
            "weekly_slots": updated_slots,
            "class_updates": {"name": "QA per-session teachers", "code": "QA-PER-SESSION-TEACHERS",
                              "course_id": self.course_id, "sessions_count": 8},
        })
        self.assertEqual({row["teacher_id"] for row in updated["sessions"]},
                         {primary["id"], per_session["id"]})
        teachers_by_day = {
            dt.date.fromisoformat(row["session_date"]).isoweekday(): row["teacher_id"]
            for row in updated["sessions"]
        }
        self.assertEqual(teachers_by_day, {1: per_session["id"], 3: primary["id"]})

        secondary_rows = self.service.class_sessions(per_session, class_id)
        self.assertTrue(secondary_rows)
        self.assertEqual({row["teacher_id"] for row in secondary_rows}, {per_session["id"]})
        assigned_session = secondary_rows[0]
        detail = self.service.timetable_detail(per_session, assigned_session["id"])
        self.assertEqual(detail["teacher_id"], per_session["id"])
        roster = self.service.class_students(per_session, class_id, session_date=assigned_session["session_date"])
        self.assertEqual([row["student_id"] for row in roster["rows"]], [student_id])
        other_session = next(row for row in updated["sessions"] if row["teacher_id"] == primary["id"])
        with self.assertRaises(AppError) as denied:
            self.service.timetable_detail(per_session, other_session["id"])
        self.assertEqual(denied.exception.status, 403)

        assistant_rows = self.service.class_sessions(assistant, class_id)
        self.assertTrue(assistant_rows)
        self.assertTrue(all(row["assistant_teacher_id"] == assistant["id"] for row in assistant_rows))
        self.assertEqual({row["id"] for row in self.service.timetable(assistant)},
                         {row["id"] for row in assistant_rows})
        assigned_assistant_session = assistant_rows[0]
        self.assertEqual(self.service.timetable_detail(assistant, assigned_assistant_session["id"])["assistant_teacher_id"], assistant["id"])
        assistant_roster = self.service.class_students(assistant, class_id, session_date=assigned_assistant_session["session_date"])
        self.assertEqual([row["student_id"] for row in assistant_roster["rows"]], [student_id])
        unassigned_session = next(row for row in updated["sessions"] if row["session_date"] and
                                  dt.date.fromisoformat(row["session_date"]).isoweekday() == 3)
        with self.assertRaises(AppError) as assistant_denied:
            self.service.timetable_detail(assistant, unassigned_session["id"])
        self.assertEqual(assistant_denied.exception.status, 403)

        self.service.close()
        self.service = CenterEduService(self.path)
        persisted_assistant = self.service.user_by_login(assistant["username"])
        reloaded = self.service.class_sessions(persisted_assistant, class_id)
        self.assertTrue(reloaded)
        self.assertTrue(all(row["assistant_teacher_id"] == persisted_assistant["id"] for row in reloaded))

    def test_weekly_recurrence_persists_multiple_teacher_intervals_notes_and_edits(self):
        teachers = self.service.db.execute(
            "SELECT * FROM users WHERE role='TEACHER' AND active=1 ORDER BY id LIMIT 3"
        ).fetchall()
        while len(teachers) < 3:
            index = len(teachers)
            self.service.db.execute(
                "INSERT INTO users(username,email,full_name,password_hash,role) VALUES(?,?,?,?,?)",
                (f"qa_recurring_teacher_{index}", f"qa-recurring-teacher-{index}@example.test",
                 f"QA recurring teacher {index}", password_hash("disposable-test-only"), "TEACHER"),
            )
            self.service.db.commit()
            teachers = self.service.db.execute(
                "SELECT * FROM users WHERE role='TEACHER' AND active=1 ORDER BY id LIMIT 3"
            ).fetchall()
        primary, second_primary, assistant = teachers
        start = (vietnam_today() + dt.timedelta(days=21)).isoformat()
        slots = two_slots()
        slots[0]["teacher_assignments"] = [
            {"teacher_id": primary["id"], "assignment_type": "PRIMARY", "start_time": "18:00", "end_time": "18:45", "note": "Mở đầu"},
            {"teacher_id": second_primary["id"], "assignment_type": "PRIMARY", "start_time": "18:45", "end_time": "19:30", "note": "Luyện tập"},
            {"teacher_id": assistant["id"], "assignment_type": "ASSISTANT", "start_time": "18:15", "end_time": "19:15", "note": "Hỗ trợ lớp"},
        ]
        slots[1]["teacher_assignments"] = [
            {"teacher_id": second_primary["id"], "assignment_type": "PRIMARY", "start_time": "19:00", "end_time": "20:30", "note": "Giáo viên chính"},
        ]
        created = self.create(code="QA-WEEKLY-MULTI-ASSIGNMENT", start=start, slots=slots)
        monday = next(row for row in created["sessions"] if dt.date.fromisoformat(row["session_date"]).isoweekday() == 1)
        self.assertEqual(
            [(row["teacher_id"], row["assignment_type"], row["start_time"], row["end_time"], row["note"])
             for row in monday["teacher_assignments"]],
            [(primary["id"], "PRIMARY", "18:00", "18:45", "Mở đầu"),
             (second_primary["id"], "PRIMARY", "18:45", "19:30", "Luyện tập"),
             (assistant["id"], "ASSISTANT", "18:15", "19:15", "Hỗ trợ lớp")],
        )

        edited_slots = [dict(slot) for slot in slots]
        edited_slots[0]["teacher_assignments"] = [dict(assignment, note=f"Đã sửa: {assignment['note']}")
                                                   for assignment in slots[0]["teacher_assignments"]]
        updated = self.service.update_class_schedule(self.admin, created["class"]["id"], {
            "version": created["class"]["version"], "effective_from": start, "weekly_slots": edited_slots,
            "class_updates": {"name": "QA-WEEKLY-MULTI-ASSIGNMENT", "code": "QA-WEEKLY-MULTI-ASSIGNMENT",
                              "course_id": self.course_id, "sessions_count": 8},
        })
        updated_monday = next(row for row in updated["sessions"] if dt.date.fromisoformat(row["session_date"]).isoweekday() == 1)
        self.assertEqual([row["note"] for row in updated_monday["teacher_assignments"]],
                         ["Đã sửa: Mở đầu", "Đã sửa: Luyện tập", "Đã sửa: Hỗ trợ lớp"])
        listed = next(row for row in self.service.classes(self.admin) if row["id"] == created["class"]["id"])
        self.assertEqual(set(listed["teacher_names"].split(",")), {primary["full_name"], second_primary["full_name"]})
        self.assertEqual([row["id"] for row in self.service.classes(self.admin, teacher=second_primary["full_name"])],
                         [created["class"]["id"]])

    def test_assistant_validation_conflict_and_reschedule_preserve_assignment(self):
        teachers = self.service.db.execute(
            "SELECT * FROM users WHERE role='TEACHER' AND active=1 ORDER BY id LIMIT 2"
        ).fetchall()
        while len(teachers) < 2:
            index = len(teachers)
            self.service.db.execute(
                "INSERT INTO users(username,email,full_name,password_hash,role) VALUES(?,?,?,?,?)",
                (f"qa_assistant_teacher_{index}", f"qa-assistant-teacher-{index}@example.test", "QA assistant teacher",
                 password_hash("disposable-test-only"), "TEACHER"),
            )
            self.service.db.commit()
            teachers = self.service.db.execute(
                "SELECT * FROM users WHERE role='TEACHER' AND active=1 ORDER BY id LIMIT 2"
            ).fetchall()
        primary, assistant = teachers
        start = (vietnam_today() + dt.timedelta(days=28)).isoformat()
        invalid_slots = two_slots()
        invalid_slots[0].update(teacher_id=primary["id"], assistant_teacher_id=primary["id"])
        with self.assertRaises(AppError) as same_teacher:
            self.create(code="QA-SAME-ASSISTANT", start=start, slots=invalid_slots)
        self.assertEqual(same_teacher.exception.status, 400)
        self.assertEqual(self.service.db.execute("SELECT COUNT(*) FROM classes WHERE code='QA-SAME-ASSISTANT'").fetchone()[0], 0)

        slots = two_slots()
        slots[0].update(teacher_id=primary["id"], assistant_teacher_id=assistant["id"])
        created = self.create(code="QA-ASSISTANT-RESCHEDULE", start=start, slots=slots)
        assigned = next(row for row in created["sessions"] if row["assistant_teacher_id"] == assistant["id"])

        conflicting_class = self.service.add_class(self.admin, {
            "course_id": self.course_id, "code": "QA-ASSISTANT-CONFLICT", "name": "Assistant conflict",
            "start_date": start, "sessions_count": 1, "teacher_id": assistant["id"],
        })
        conflict_session = {
            "class_id": conflicting_class["id"], "session_date": assigned["session_date"],
            "start_time": assigned["start_time"], "end_time": assigned["end_time"],
            "room": "QA-DIFFERENT-ROOM",
        }
        with self.assertRaises(AppError) as conflict:
            self.service.add_timetable(self.admin, conflict_session)
        self.assertEqual(conflict.exception.code, "TEACHER_SCHEDULE_CONFLICT")

        move_conflict = self.service.add_timetable(self.admin, {
            **conflict_session,
            "session_date": (dt.date.fromisoformat(assigned["session_date"]) + dt.timedelta(days=1)).isoformat(),
        })
        with self.assertRaises(AppError) as shift_conflict:
            self.service.change_class_start_date(self.admin, {
                "class_url": "QA-ASSISTANT-RESCHEDULE", "new_start_date": (dt.date.fromisoformat(start) + dt.timedelta(days=1)).isoformat(),
            })
        self.assertEqual(shift_conflict.exception.code, "TEACHER_SCHEDULE_CONFLICT")
        self.assertEqual(self.service.class_detail(created["class"]["id"], self.admin)["start_date"], start)
        self.service.cancel_timetable(self.admin, move_conflict["id"])
        shifted_start = (dt.date.fromisoformat(start) + dt.timedelta(days=1)).isoformat()
        self.service.change_class_start_date(self.admin, {
            "class_url": "QA-ASSISTANT-RESCHEDULE", "new_start_date": shifted_start,
        })
        shifted_assigned = next(row for row in self.service.class_sessions(self.admin, created["class"]["id"])
                                if row["status"] == "SCHEDULED" and row["assistant_teacher_id"] == assistant["id"])
        self.assertEqual(shifted_assigned["session_date"], (dt.date.fromisoformat(assigned["session_date"]) + dt.timedelta(days=1)).isoformat())

        replacement_date = (dt.date.fromisoformat(shifted_assigned["session_date"]) + dt.timedelta(days=100)).isoformat()
        moved = self.service.reschedule_timetable(self.admin, shifted_assigned["id"], {"session_date": replacement_date})
        self.assertEqual(moved["cancelled"]["status"], "CANCELLED")
        self.assertEqual(moved["replacement"]["assistant_teacher_id"], assistant["id"])
        assistant_rows = self.service.class_sessions(assistant, created["class"]["id"])
        self.assertIn(moved["replacement"]["id"], {row["id"] for row in assistant_rows})

        cancelled_for_restore = next(row for row in assistant_rows if row["status"] == "SCHEDULED")
        self.service.cancel_timetable(self.admin, cancelled_for_restore["id"])
        restored = self.service.restore_cancelled_session(self.admin, {
            "class_url": "QA-ASSISTANT-RESCHEDULE", "cancelled_session_date": cancelled_for_restore["session_date"],
        })
        self.assertEqual(restored["assistant_teacher_id"], assistant["id"])

        unassigned_lesson = next(row for row in created["sessions"] if row["assistant_teacher_id"] is None)
        with self.assertRaises(AppError) as assistant_without_primary:
            self.service.update_timetable(self.admin, unassigned_lesson["id"], {
                "assistant_teacher_id": assistant["id"],
            })
        self.assertEqual(assistant_without_primary.exception.status, 400)
        reassigned = self.service.update_timetable(self.admin, unassigned_lesson["id"], {
            "teacher_id": primary["id"],
            "assistant_teacher_id": assistant["id"],
        })
        self.assertEqual(reassigned["assistant_teacher_id"], assistant["id"])
        with self.assertRaises(AppError) as teacher_reassign:
            self.service.update_timetable(assistant, unassigned_lesson["id"], {
                "assistant_teacher_id": primary["id"],
            })
        self.assertEqual(teacher_reassign.exception.status, 403)

    def test_configured_session_slots_drive_class_time_and_persist(self):
        monday = self.service.add_session_slot(self.admin, {
            "code": "QA-WEEKLY-MONDAY", "name": "Ca thứ Hai QA", "start_time": "18:30", "end_time": "20:00",
            "day_of_weeks": [1],
        })
        wednesday = self.service.add_session_slot(self.admin, {
            "code": "QA-WEEKLY-WEDNESDAY", "name": "Ca thứ Tư QA", "start_time": "17:00", "end_time": "18:30",
            "day_of_weeks": [3],
        })
        start = (vietnam_today() + dt.timedelta(days=21)).isoformat()
        created = self.service.create_class_workflow(self.admin, {
            "course_id": self.course_id, "code": "QA-CONFIGURED-SESSION-SLOTS", "name": "QA configured slots",
            "start_date": start,
            "weekly_slots": [
                {"weekday": 1, "session_slot_id": monday["id"], "start_time": "08:00", "end_time": "09:00"},
                {"weekday": 3, "session_slot_id": wednesday["id"], "start_time": "09:00", "end_time": "10:00"},
            ],
            "sessions": [], "student_ids": [],
        })
        rows = created["sessions"]
        self.assertTrue(all(row["session_slot_id"] in {monday["id"], wednesday["id"]} for row in rows))
        self.assertEqual({(row["session_slot_id"], row["start_time"], row["end_time"]) for row in rows}, {
            (monday["id"], "18:30", "20:00"), (wednesday["id"], "17:00", "18:30"),
        })
        with self.assertRaises(AppError):
            self.service.create_class_workflow(self.admin, {
                "course_id": self.course_id, "code": "QA-CONFIGURED-SLOT-WEEKDAY", "name": "Invalid slot day",
                "start_date": start,
                "weekly_slots": [
                    {"weekday": 2, "session_slot_id": monday["id"]},
                    {"weekday": 3, "session_slot_id": wednesday["id"]},
                ],
                "sessions": [], "student_ids": [],
            })

    def test_edit_keeps_past_completed_and_attendance_but_updates_future_with_metadata(self):
        start = (vietnam_today() - dt.timedelta(days=14)).isoformat()
        student = self.service.db.execute("SELECT id FROM students WHERE status='ACTIVE' ORDER BY id LIMIT 1").fetchone()[0]
        created = self.create(code="HISTORY-SLOTS", start=start, students=[student])
        class_id = created["class"]["id"]
        enrollment = created["enrollments"][0]
        self.assertEqual((enrollment["start_date"], enrollment["sessions_count"], enrollment["schedule"]),
                         (start, 8, "1,3"))
        first = created["sessions"][0]
        self.service.db.execute("UPDATE timetable_sessions SET status='COMPLETED' WHERE id=?", (first["id"],))
        self.service.db.execute(
            "INSERT INTO attendance(class_id,student_id,session_date,status,marked_by) VALUES(?,?,?,?,?)",
            (class_id, student, first["session_date"], "PRESENT", self.admin["id"]),
        )
        self.service.db.commit()
        effective = vietnam_today().isoformat()
        before = self.service.class_sessions(self.admin, class_id)
        protected = {row["id"]: dict(row) for row in before if row["session_date"] < effective or row["status"] == "COMPLETED"}
        future = [row for row in before if row["status"] == "SCHEDULED" and row["session_date"] >= effective]
        changed = self.service.update_class_schedule(self.admin, class_id, {
            "effective_from": effective, "weekly_slots": two_slots(2, 4),
            "version": created["class"]["version"],
            "class_updates": {"name": "History renamed", "code": "HISTORY-SLOTS", "course_id": self.course_id,
                              "sessions_count": 8, "max_students": 12, "notes": "Lịch mới"},
        })
        self.assertEqual(changed["class"]["name"], "History renamed")
        self.assertEqual(changed["class"]["schedule"], "2,4")
        self.assertEqual(changed["class"]["max_students"], 12)
        self.assertEqual(changed["updated_count"], len(future))
        after = {row["id"]: row for row in changed["sessions"]}
        for row_id, old in protected.items():
            self.assertEqual({key: after[row_id][key] for key in ("session_date", "start_time", "end_time", "room", "status")},
                             {key: old[key] for key in ("session_date", "start_time", "end_time", "room", "status")})
        expected_dates = weekly_session_dates(effective, [2, 4], len(future))
        self.assertEqual([after[row["id"]]["session_date"] for row in future], expected_dates)
        self.assertEqual(changed["class"]["end_date"], max(row["session_date"] for row in after.values() if row["status"] != "CANCELLED"))
        self.assertEqual(self.service.db.execute("SELECT COUNT(*) FROM attendance WHERE class_id=?", (class_id,)).fetchone()[0], 1)
        self.service.close()
        self.service = CenterEduService(self.path)
        self.assertEqual(self.service.class_detail(class_id, self.service.user_by_login("admin"))["schedule"], "2,4")

    def test_conflict_and_stale_version_leave_class_sessions_and_audit_unchanged(self):
        start = (vietnam_today() + dt.timedelta(days=21)).isoformat()
        target = weekly_session_dates(start, [2, 4], 1)[0]
        created = self.create(code="CONFLICT-SLOTS", start=start)
        class_id = created["class"]["id"]
        teacher = self.service.db.execute("SELECT id FROM users WHERE role='TEACHER' AND active=1 ORDER BY id LIMIT 1").fetchone()[0]
        self.service.create_class_workflow(self.admin, {
            "course_id": self.course_id, "code": "BLOCKER-SLOTS", "name": "Blocker", "teacher_id": teacher,
            "sessions": [{"session_date": target, "start_time": "18:00", "end_time": "19:30", "room": "BLOCKER"}],
        })
        before_class = self.service.class_detail(class_id, self.admin)
        before_sessions = self.service.class_sessions(self.admin, class_id)
        before_audits = self.service.db.execute("SELECT COUNT(*) FROM audit_events").fetchone()[0]
        with self.assertRaises(AppError) as conflict:
            self.service.update_class_schedule(self.admin, class_id, {
                "effective_from": start, "weekly_slots": two_slots(2, 4), "version": before_class["version"],
                "class_updates": {"name": "Must rollback", "teacher_id": teacher},
            })
        self.assertEqual(conflict.exception.code, "TEACHER_SCHEDULE_CONFLICT")
        self.assertEqual(self.service.class_detail(class_id, self.admin), before_class)
        self.assertEqual(self.service.class_sessions(self.admin, class_id), before_sessions)
        self.assertEqual(self.service.db.execute("SELECT COUNT(*) FROM audit_events").fetchone()[0], before_audits)
        with self.assertRaises(AppError) as stale:
            self.service.update_class_schedule(self.admin, class_id, {
                "effective_from": start, "weekly_slots": two_slots(2, 4), "version": before_class["version"] + 1,
            })
        self.assertEqual(stale.exception.code, "CONFLICT")

    def test_schedule_can_initialize_an_unscheduled_class_and_rejects_missing_token(self):
        start = (vietnam_today() + dt.timedelta(days=10)).isoformat()
        classroom = self.service.add_class(self.admin, {
            "course_id": self.course_id, "code": "NO-LESSONS-YET", "name": "No lessons yet",
            "start_date": start, "sessions_count": 4,
        })
        class_id = classroom["id"]
        body = {"effective_from": start, "weekly_slots": two_slots(2, 4),
                "class_updates": {"name": "Now scheduled", "sessions_count": 4}}
        with self.assertRaises(AppError) as missing:
            self.service.update_class_schedule(self.admin, class_id, body)
        self.assertEqual(missing.exception.status, 428)
        self.assertEqual(self.service.class_sessions(self.admin, class_id), [])
        result = self.service.update_class_schedule(self.admin, class_id, {**body, "version": classroom["version"]})
        self.assertEqual(result["updated_count"], 4)
        self.assertEqual(result["class"]["name"], "Now scheduled")
        self.assertEqual(result["class"]["end_date"], result["sessions"][-1]["session_date"])

    def test_initial_schedule_can_use_past_class_start_but_edits_remain_future_only(self):
        start = (vietnam_today() - dt.timedelta(days=14)).isoformat()
        classroom = self.service.add_class(self.admin, {
            "course_id": self.course_id, "code": "BACKDATED-INITIAL-SCHEDULE", "name": "Backdated initial schedule",
            "start_date": start, "sessions_count": 8,
        })
        created = self.service.update_class_schedule(self.admin, classroom["id"], {
            "version": classroom["version"], "effective_from": start, "weekly_slots": two_slots(),
        })
        self.assertEqual(created["updated_count"], 8)
        self.assertEqual(created["sessions"][0]["session_date"], weekly_session_dates(start, [1, 3], 1)[0])
        with self.assertRaises(AppError) as edit:
            self.service.update_class_schedule(self.admin, classroom["id"], {
                "version": created["class"]["version"], "effective_from": start, "weekly_slots": two_slots(2, 4),
            })
        self.assertEqual(edit.exception.message, "Ngày áp dụng lịch mới không được ở quá khứ")

    def test_cancelled_history_unique_collision_rolls_back_every_change(self):
        start = (vietnam_today() + dt.timedelta(days=21)).isoformat()
        classroom = self.create(code="CANCELLED-KEY", start=start)["class"]
        class_id = classroom["id"]
        target_date = weekly_session_dates(start, [2, 4], 1)[0]
        target_weekday = dt.date.fromisoformat(target_date).isoweekday()
        target_slot = next(slot for slot in two_slots(2, 4) if slot["weekday"] == target_weekday)
        historical = self.service.add_timetable(self.admin, {
            "class_id": class_id, "session_date": target_date,
            "start_time": target_slot["start_time"], "end_time": target_slot["end_time"], "room": target_slot["room"],
        })
        self.service.cancel_timetable(self.admin, historical["id"])
        before_class = self.service.class_detail(class_id, self.admin)
        before_rows = self.service.class_sessions(self.admin, class_id)
        before_audits = self.service.db.execute("SELECT COUNT(*) FROM audit_events").fetchone()[0]
        with self.assertRaises(AppError) as conflict:
            self.service.update_class_schedule(self.admin, class_id, {
                "effective_from": start, "weekly_slots": two_slots(2, 4),
                "version": before_class["version"], "class_updates": {"name": "Should not persist"},
            })
        self.assertEqual(conflict.exception.code, "DUPLICATE_TIMETABLE")
        self.assertEqual(self.service.class_detail(class_id, self.admin), before_class)
        self.assertEqual(self.service.class_sessions(self.admin, class_id), before_rows)
        self.assertEqual(self.service.db.execute("SELECT COUNT(*) FROM audit_events").fetchone()[0], before_audits)

    def test_attendance_and_roles_and_branch_scope(self):
        start = (vietnam_today() + dt.timedelta(days=21)).isoformat()
        created = self.create(code="SCOPED-SLOTS", start=start)
        class_id = created["class"]["id"]
        future = created["sessions"][0]
        student = self.service.db.execute("SELECT * FROM users WHERE role='STUDENT' ORDER BY id LIMIT 1").fetchone()
        payload = {"effective_from": start, "weekly_slots": two_slots(2, 4), "version": created["class"]["version"]}
        with self.assertRaises(AppError) as forbidden:
            self.service.update_class_schedule(student, class_id, payload)
        self.assertEqual(forbidden.exception.status, 403)
        enrolled_student = self.service.db.execute("SELECT id FROM students WHERE status='ACTIVE' ORDER BY id LIMIT 1").fetchone()[0]
        self.service.db.execute("INSERT INTO attendance(class_id,student_id,session_date,status,marked_by) VALUES(?,?,?,?,?)",
                                (class_id, enrolled_student, future["session_date"], "PRESENT", self.admin["id"]))
        self.service.db.commit()
        with self.assertRaises(AppError) as marked:
            self.service.update_class_schedule(self.admin, class_id, payload)
        self.assertEqual(marked.exception.code, "ATTENDANCE_EXISTS")

        self.service.db.execute("INSERT OR IGNORE INTO bm_branches(id,tenant_id,code,name) VALUES(2,1,'QA-B2','QA Branch Two')")
        self.service.db.execute(
            "INSERT INTO users(username,email,full_name,password_hash,role) VALUES(?,?,?,?,?)",
            ("qa_schedule_manager", "qa-schedule-manager@example.test", "QA schedule manager", password_hash("disposable-test-only"), "BRANCH_MANAGER"),
        )
        manager_id = self.service.db.execute("SELECT id FROM users WHERE username='qa_schedule_manager'").fetchone()[0]
        self.service.db.execute("INSERT INTO bm_user_roles(user_id,tenant_id,role) VALUES(?,?,?)", (manager_id, 1, "BRANCH_MANAGER"))
        self.service.db.execute("INSERT INTO bm_manager_assignments(tenant_id,branch_id,user_id,role) VALUES(?,?,?,?)", (1, 2, manager_id, "BRANCH_MANAGER"))
        self.service.db.commit()
        manager = self.service.user_by_login("qa_schedule_manager")
        with self.assertRaises(AppError) as cross_branch:
            self.service.update_class_schedule(manager, class_id, payload)
        self.assertIn(cross_branch.exception.status, (403, 404))
        own_class = self.service.add_class(self.admin, {
            "course_id": self.course_id, "code": "MANAGER-BRANCH-TWO", "name": "Manager branch two",
            "start_date": start, "sessions_count": 4, "branch_id": 2,
        })
        teacher_in_other_branch = self.service.db.execute(
            "SELECT id FROM users WHERE role='TEACHER' AND active=1 ORDER BY id LIMIT 1"
        ).fetchone()[0]
        with self.assertRaises(AppError) as teacher_scope:
            self.service.update_class_schedule(manager, own_class["id"], {
                "effective_from": start, "weekly_slots": two_slots(2, 4), "version": own_class["version"],
                "class_updates": {"teacher_id": teacher_in_other_branch},
            })
        self.assertIn(teacher_scope.exception.status, (403, 404))
        with self.assertRaises(AppError) as assistant_scope:
            self.service.update_class_schedule(manager, own_class["id"], {
                "effective_from": start, "weekly_slots": [
                    {**two_slots(2, 4)[0], "assistant_teacher_id": teacher_in_other_branch}, two_slots(2, 4)[1],
                ], "version": own_class["version"],
            })
        self.assertIn(assistant_scope.exception.status, (403, 404))


if __name__ == "__main__":
    unittest.main()
