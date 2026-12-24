from __future__ import annotations

import tempfile
import unittest
from pathlib import Path

from app import AppError, CenterEduService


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


if __name__ == "__main__":
    unittest.main()
