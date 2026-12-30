from __future__ import annotations

import sqlite3
import tempfile
import unittest
from pathlib import Path

from app import AppError, CenterEduService, connect


class CrmLeadContractConversionTests(unittest.TestCase):
    def setUp(self) -> None:
        self.tmp = tempfile.TemporaryDirectory(prefix="crm-lead-contract-conversion-")
        self.db_path = Path(self.tmp.name) / "isolated.sqlite3"
        self.service = CenterEduService(self.db_path)
        self.actor = self.service.db.execute("SELECT * FROM users WHERE role='ADMIN' ORDER BY id LIMIT 1").fetchone()
        branch = self.service.db.execute("SELECT id FROM bm_branches WHERE status='active' ORDER BY id LIMIT 1").fetchone()
        self.branch_id = int(branch["id"])
        course = self.service.db.execute(
            "INSERT INTO courses(code,name,level,sessions_count,fee_method,fee,unit) VALUES(?,?,?,?,?,?,?)",
            ("QA-LEAD-COURSE", "QA Lead Contract Course", "KIDS", 24, "Theo buổi", 350000, "Buổi"),
        )
        self.course_id = int(course.lastrowid)
        classroom = self.service.db.execute(
            "INSERT INTO classes(course_id,code,name,start_date,schedule,sessions_count,status) VALUES(?,?,?,?,?,?,?)",
            (self.course_id, "QA-LEAD-CLASS", "QA Lead Contract Class", "2026-12-10", "Thứ Hai, Thứ Năm", 24, "OPEN"),
        )
        self.class_id = int(classroom.lastrowid)
        branch_actor = self.service.branch_actor(self.actor)
        self.service.branch_store.map_entity(
            entity="class", entity_id=self.class_id, tenant_id=branch_actor.tenant_id,
            branch_id=self.branch_id, commit=False,
        )
        self.service.db.commit()

    def tearDown(self) -> None:
        self.service.db.close()
        self.tmp.cleanup()

    def lead(self, code: str = "QA-LEAD-001") -> dict[str, object]:
        return self.service.add_potential_customer(self.actor, {
            "customer_code": code,
            "full_name": "QA Lead Student",
            "phone": "0900000101",
            "email": "qa.lead@example.test",
            "parent_name": "QA Lead Parent",
            "parent_phone": "0900000102",
            "parent_email": "qa.parent@example.test",
            "source": "QA acceptance",
            "branch_id": self.branch_id,
        })

    def contract_payload(self, lead_id: int, code: str, *, with_class: bool = True) -> dict[str, object]:
        line: dict[str, object] = {
            "catalog_item_id": f"COURSE:{self.course_id}",
            "quantity": 24,
            "unit_price": 350000,
            "discount": 0,
        }
        if with_class:
            line["class_id"] = self.class_id
        return {
            "contract_code": code,
            "customer_type": "LEAD",
            "account_id": lead_id,
            "created_date": "2026-12-09",
            "lines": [line],
            "paid_amount": 0,
        }

    def test_create_from_lead_persists_linked_student_parent_enrollment_and_pending_approval(self) -> None:
        lead = self.lead()
        contract = self.service.add_finance_contract(
            self.actor, self.contract_payload(int(lead["id"]), "QA-LEAD-CONTRACT-001")
        )

        student = self.service.db.execute(
            "SELECT * FROM students WHERE potential_customer_id=?", (lead["id"],)
        ).fetchone()
        self.assertIsNotNone(student)
        self.assertEqual(student["full_name"], lead["full_name"])
        self.assertEqual(student["student_code"], lead["customer_code"])
        self.assertEqual(student["parent1_name"], "QA Lead Parent")
        self.assertEqual(contract["student_id"], student["id"])
        self.assertEqual(contract["account_id"], lead["id"], "keep the CRM identity on the contract")
        self.assertEqual(contract["status_learning"], 7)
        self.assertEqual(contract["total_amount"], 8400000)
        self.assertEqual(contract["debt_amount"], 8400000)
        listed = next(row for row in self.service.finance_contracts(self.actor) if row["contract_code"] == contract["contract_code"])
        self.assertEqual(listed["enrollment_confirmation_status"], "PENDING")
        self.assertEqual(listed["class_code"], "QA-LEAD-CLASS")
        self.assertEqual(listed["class_name"], "QA Lead Contract Class")

        parent = self.service.db.execute("SELECT * FROM parents WHERE student_id=?", (student["id"],)).fetchone()
        self.assertIsNotNone(parent)
        self.assertEqual(parent["full_name"], "QA Lead Parent")
        self.assertEqual(parent["phone"], "0900000102")
        self.assertEqual(parent["source_type"], "CRM")

        enrollment = self.service.db.execute(
            "SELECT * FROM enrollments WHERE class_id=? AND student_id=?", (self.class_id, student["id"])
        ).fetchone()
        confirmation = self.service.db.execute(
            "SELECT * FROM enrollment_confirmations WHERE contract_code=?", (contract["contract_code"],)
        ).fetchone()
        self.assertIsNotNone(enrollment)
        self.assertEqual(enrollment["status"], "ENROLLED")
        self.assertEqual(enrollment["start_date"], "2026-12-10")
        self.assertEqual(enrollment["sessions_count"], 24)
        self.assertIsNotNone(confirmation)
        self.assertEqual(confirmation["status"], "PENDING")

        invoice = self.service.add_finance_bill(self.actor, {
            "invoice_code": "QA-LEAD-CONTRACT-001-INVOICE",
            "contract_code": contract["contract_code"],
            "customer_name": lead["full_name"],
            "total_amount": contract["total_amount"],
            "payment_amount": 1000000,
            "invoice_date": "2026-12-09",
        })
        confirmed_invoice = self.service.confirm_finance_bill(self.actor, invoice["id"])
        self.assertEqual(confirmed_invoice["confirmation_status"], "CONFIRMED")
        self.assertEqual(
            self.service.db.execute(
                "SELECT status FROM enrollment_confirmations WHERE contract_code=?",
                (contract["contract_code"],),
            ).fetchone()["status"],
            "PENDING",
            "invoice approval must not implicitly confirm enrollment",
        )

        self.service.db.close()
        self.service = CenterEduService(self.db_path)
        self.actor = self.service.db.execute("SELECT * FROM users WHERE role='ADMIN' ORDER BY id LIMIT 1").fetchone()
        persisted = self.service.finance_contract_detail(self.actor, contract["id"])
        self.assertEqual(persisted["student_id"], student["id"])
        self.assertEqual(persisted["student_name"], "QA Lead Student")
        self.assertEqual(self.service.db.execute("SELECT COUNT(*) FROM parents WHERE student_id=?", (student["id"],)).fetchone()[0], 1)
        self.assertEqual(self.service.db.execute("SELECT COUNT(*) FROM enrollments WHERE student_id=?", (student["id"],)).fetchone()[0], 1)

    def test_existing_lead_contract_can_link_class_without_null_student_api_failure(self) -> None:
        lead = self.lead("QA-LEAD-002")
        self.service.db.execute(
            "INSERT INTO finance_contracts(contract_code,customer_type,account_id,created_date,total_amount,paid_amount,debt_amount) "
            "VALUES(?, 'LEAD', ?, '2026-12-09', 2400000, 0, 2400000)",
            ("QA-LEAD-LEGACY-002", lead["id"]),
        )
        self.service.db.commit()
        legacy = self.service.db.execute(
            "SELECT * FROM finance_contracts WHERE contract_code='QA-LEAD-LEGACY-002'"
        ).fetchone()

        result = self.service.add_finance_contract_class(self.actor, legacy["id"], {
            "version": legacy["version"], "class_id": self.class_id, "course_id": self.course_id,
            "start_date": "2026-12-10",
        })

        linked = self.service.db.execute("SELECT * FROM finance_contracts WHERE id=?", (legacy["id"],)).fetchone()
        self.assertIsNotNone(linked["student_id"])
        self.assertEqual(result["contract"]["student_id"], linked["student_id"])
        self.assertIsNotNone(self.service.db.execute(
            "SELECT 1 FROM enrollment_confirmations WHERE contract_code=? AND status='PENDING'",
            (legacy["contract_code"],),
        ).fetchone())
        with self.assertRaises(AppError) as raised:
            self.service.add_finance_contract_class(self.actor, legacy["id"], {
                "version": linked["version"], "class_id": self.class_id + 999, "course_id": self.course_id,
            })
        self.assertEqual(raised.exception.code, "CLASS_NOT_FOUND")
        self.assertEqual(self.service.db.execute(
            "SELECT COUNT(*) FROM enrollments WHERE student_id=?", (linked["student_id"],)
        ).fetchone()[0], 1)

    def test_parent_fields_update_on_crm_record_and_legacy_contract_without_class_creates_student(self) -> None:
        lead = self.lead("QA-LEAD-003")
        updated = self.service.update_potential_customer(self.actor, lead["id"], {
            "version": lead["version"], "parent_phone": "0900000199",
        })
        self.assertEqual(updated["parent_phone"], "0900000199")
        contract = self.service.add_finance_contract(
            self.actor, self.contract_payload(int(lead["id"]), "QA-LEAD-CONTRACT-003", with_class=False)
        )
        student = self.service.db.execute("SELECT * FROM students WHERE potential_customer_id=?", (lead["id"],)).fetchone()
        self.assertEqual(contract["student_id"], student["id"])
        self.assertEqual(student["parent1_phone"], "0900000199")
        self.assertIsNone(self.service.db.execute(
            "SELECT 1 FROM enrollments WHERE student_id=?", (student["id"],)
        ).fetchone(), "a student without a selected class must not be enrolled implicitly")

    def test_demo_prospect_profile_survives_edit_and_converts_both_guardians(self) -> None:
        lead = self.service.add_potential_customer(self.actor, {
            "customer_code": "QA-LEAD-PROFILE-004",
            "full_name": "QA Prospect Profile",
            "english_name": "QA Learner",
            "gender": "Nữ",
            "identity_code": "QA-IDENTITY-004",
            "phone": "0900000401",
            "email": "qa.prospect@example.test",
            "zalo": "qa-prospect-zalo",
            "facebook": "qa-prospect-facebook",
            "skype": "qa-prospect-skype",
            "city": "Hà Nội",
            "district": "Vĩnh Thanh",
            "address": "175 Ngọc chi",
            "birth_place": "Hà Nội",
            "school": "Trường QA",
            "class_learned": "Lớp 7",
            "center_learned": "Trung tâm cũ QA",
            "interested_courses": ["KIDS 2", "IELTS nền tảng", "KIDS 2"],
            "study_purposes": ["IELTS", "SAT", "IELTS"],
            "study_purpose": "Giao tiếp và học tập",
            "class_time_frame": "Tối Thứ 2 và Thứ 5",
            "source_type": "Người thân giới thiệu",
            "source_id": "QA-REFERRAL-004",
            "referrer_membership_id": "QA-MEMBER-004",
            "test_status": "Chưa kiểm tra",
            "parent_name": "QA Guardian One",
            "parent_phone": "0900000402",
            "parent_email": "guardian-one@example.test",
            "parent_date_of_birth": "1985-02-03",
            "parent_job": "Kế toán",
            "parent_organization": "Công ty QA",
            "parent_position": "Quản lý",
            "parent_zalo": "guardian-one-zalo",
            "parent_facebook": "guardian-one-facebook",
            "parent_membership_id": "QA-GUARDIAN-ONE",
            "parent_address": "Địa chỉ gia đình QA",
            "other_parent_name": "QA Guardian Two",
            "other_parent_phone": "0900000403",
            "other_parent_email": "guardian-two@example.test",
            "other_parent_date_of_birth": "1983-07-08",
            "other_parent_job": "Kỹ sư",
            "other_parent_organization": "Nhà máy QA",
            "other_parent_position": "Trưởng nhóm",
            "other_parent_zalo": "guardian-two-zalo",
            "other_parent_facebook": "guardian-two-facebook",
            "other_parent_membership_id": "QA-GUARDIAN-TWO",
            "branch_id": self.branch_id,
        })
        self.assertEqual(lead["interested_courses"], ["KIDS 2", "IELTS nền tảng"])
        self.assertEqual(lead["study_purposes"], ["IELTS", "SAT"])

        updated = self.service.update_potential_customer(self.actor, lead["id"], {
            "version": lead["version"],
            "interested_courses": ["KIDS 2"],
            "study_purposes": ["SAT"],
            "other_parent_phone": "0900000499",
            "full_body": False,
        })
        self.assertEqual(updated["interested_courses"], ["KIDS 2"])
        self.assertEqual(updated["study_purposes"], ["SAT"])
        self.assertEqual(updated["other_parent_phone"], "0900000499")
        self.assertEqual(updated["parent_job"], "Kế toán")

        with self.assertRaises(AppError) as invalid_date:
            self.service.update_potential_customer(self.actor, lead["id"], {
                "version": updated["version"], "parent_date_of_birth": "not-a-date",
            })
        self.assertEqual(invalid_date.exception.code, "VALIDATION_ERROR")

        contract = self.service.add_finance_contract(
            self.actor, self.contract_payload(int(lead["id"]), "QA-LEAD-PROFILE-CONTRACT-004", with_class=False)
        )
        student = self.service.db.execute(
            "SELECT * FROM students WHERE potential_customer_id=?", (lead["id"],)
        ).fetchone()
        self.assertEqual(student["english_name"], "QA Learner")
        self.assertEqual(student["identifier"], "QA-IDENTITY-004")
        self.assertEqual(student["gender"], "Nữ")
        self.assertEqual(student["province"], "Hà Nội")
        self.assertEqual(student["ward"], "Vĩnh Thanh")
        self.assertEqual(student["address"], "175 Ngọc chi")
        self.assertEqual(student["school"], "Trường QA")
        self.assertEqual(student["class_name"], "Lớp 7")
        self.assertEqual(student["parent1_name"], "QA Guardian One")
        self.assertEqual(student["parent2_name"], "QA Guardian Two")
        self.assertEqual(contract["student_id"], student["id"])

        parents = self.service.db.execute(
            "SELECT relationship,full_name,job,membership_id,student_id FROM parents WHERE student_id=? ORDER BY id",
            (student["id"],),
        ).fetchall()
        self.assertEqual(len(parents), 2)
        self.assertEqual((parents[0]["relationship"], parents[0]["full_name"], parents[0]["job"], parents[0]["membership_id"]),
                         ("Phụ huynh 1", "QA Guardian One", "Kế toán", "QA-GUARDIAN-ONE"))
        self.assertEqual((parents[1]["relationship"], parents[1]["full_name"], parents[1]["job"], parents[1]["membership_id"]),
                         ("Phụ huynh 2", "QA Guardian Two", "Kỹ sư", "QA-GUARDIAN-TWO"))

    def test_legacy_potential_customer_table_gets_profile_columns_without_losing_rows(self) -> None:
        legacy_path = Path(self.tmp.name) / "legacy.sqlite3"
        legacy = sqlite3.connect(legacy_path)
        legacy.execute(
            "CREATE TABLE potential_customers (id INTEGER PRIMARY KEY AUTOINCREMENT, customer_code TEXT NOT NULL UNIQUE, full_name TEXT NOT NULL)"
        )
        legacy.execute(
            "INSERT INTO potential_customers(customer_code,full_name) VALUES(?,?)",
            ("QA-LEGACY-LEAD", "Legacy QA Prospect"),
        )
        legacy.commit()
        legacy.close()

        migrated = connect(legacy_path)
        try:
            row = migrated.execute("SELECT * FROM potential_customers WHERE customer_code=?", ("QA-LEGACY-LEAD",)).fetchone()
            columns = {item[1] for item in migrated.execute("PRAGMA table_info(potential_customers)").fetchall()}
            self.assertEqual(row["full_name"], "Legacy QA Prospect")
            self.assertEqual(row["english_name"], "")
            self.assertEqual(row["interested_courses_json"], "[]")
            self.assertTrue({"other_parent_email", "study_purpose", "parent_membership_id"}.issubset(columns))
            default_chain = migrated.execute(
                "SELECT status,created_at,created_by FROM potential_customer_care_chains WHERE potential_customer_id=?",
                (row["id"],),
            ).fetchone()
            self.assertIsNotNone(default_chain)
            self.assertEqual(default_chain["status"], "ACTIVE")
            self.assertTrue(default_chain["created_at"])
            self.assertIsNone(default_chain["created_by"], "a migration must not invent the original prospect creator")
        finally:
            migrated.close()


if __name__ == "__main__":
    unittest.main()
