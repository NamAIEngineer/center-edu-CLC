from __future__ import annotations

import tempfile
import unittest
from pathlib import Path

from app import AppError, CenterEduService


class FinanceContractCourseCatalogTests(unittest.TestCase):
    def setUp(self) -> None:
        self.tmp = tempfile.TemporaryDirectory(prefix="finance-contract-course-catalog-")
        self.service = CenterEduService(Path(self.tmp.name) / "isolated.sqlite3")
        self.actor = self.service.db.execute("SELECT * FROM users WHERE role='ADMIN' ORDER BY id LIMIT 1").fetchone()
        self.student = self.service.db.execute("SELECT id FROM students ORDER BY id LIMIT 1").fetchone()
        self.course_id = self.service.db.execute(
            "INSERT INTO courses(code,name,level,sessions_count,fee_method,fee,unit) VALUES(?,?,?,?,?,?,?)",
            ("QA-LINKED-COURSE", "QA Linked Course", "KIDS", 24, "COURSE", 8400000, "Khóa"),
        ).lastrowid
        self.service.db.commit()

    def tearDown(self) -> None:
        self.service.db.close()
        self.tmp.cleanup()

    def contract_payload(self, code: str) -> dict[str, object]:
        return {
            "contract_code": code,
            "customer_type": "STUDENT",
            "student_id": self.student["id"],
            "course_id": str(self.course_id),
            "item_id": "",
            "created_date": "2026-12-07",
            "total_amount": 8400000,
        }

    def test_active_unmapped_course_is_selectable_and_saved_as_course_relation(self) -> None:
        catalog = self.service.finance_contract_catalog(self.actor)
        entries = [row for row in catalog if row["course_id"] == self.course_id]
        self.assertEqual(len(entries), 1)
        self.assertEqual(entries[0]["id"], f"COURSE:{self.course_id}")
        self.assertEqual(entries[0]["catalog_source"], "COURSE")
        self.assertEqual(entries[0]["unit_price"], 8400000)
        self.assertEqual(entries[0]["default_quantity"], 1)
        self.assertEqual(entries[0]["unit"], "Khóa")

        contract = self.service.add_finance_contract(self.actor, self.contract_payload("HD-QA-COURSE-01"))
        self.assertEqual(contract["course_id"], self.course_id)
        self.assertIsNone(contract["item_id"])
        self.assertEqual(contract["package_name"], "QA Linked Course")
        listed = self.service.finance_contracts(self.actor, query="QA Linked Course")
        self.assertEqual(len(listed), 1)
        self.assertEqual(listed[0]["course_id"], self.course_id)
        self.assertEqual(listed[0]["course_name"], "QA Linked Course")

    def test_session_pricing_defaults_to_course_session_count_and_preserves_total(self) -> None:
        course_id = self.service.db.execute(
            "INSERT INTO courses(code,name,level,sessions_count,fee_method,fee,unit) VALUES(?,?,?,?,?,?,?)",
            ("QA-SESSION-COURSE", "QA Session Course", "KIDS", 24, "Theo buổi", 350000, "Khóa"),
        ).lastrowid
        self.service.db.commit()

        entry = next(row for row in self.service.finance_contract_catalog(self.actor) if row["course_id"] == course_id)
        self.assertEqual(entry["unit"], "Buổi", "fee method must control the displayed contract unit")
        self.assertEqual(entry["unit_price"], 350000)
        self.assertEqual(entry["default_quantity"], 24)

        payload = {
            "contract_code": "HD-QA-SESSION-DEFAULTS",
            "customer_type": "STUDENT",
            "student_id": self.student["id"],
            "created_date": "2026-12-07",
            "lines": [{"catalog_item_id": f"COURSE:{course_id}"}],
        }
        contract = self.service.add_finance_contract(self.actor, payload)
        detail = self.service.finance_contract_detail(self.actor, contract["id"])
        self.assertEqual(detail["total_amount"], 8400000)
        self.assertEqual(detail["lines"][0]["unit"], "Buổi")
        self.assertEqual(detail["lines"][0]["unit_price"], 350000)
        self.assertEqual(detail["lines"][0]["quantity"], 24)
        self.assertEqual(detail["lines"][0]["amount"], 8400000)

    def test_monthly_course_defaults_to_one_month_and_clear_unit(self) -> None:
        course_id = self.service.db.execute(
            "INSERT INTO courses(code,name,level,sessions_count,fee_method,fee,unit) VALUES(?,?,?,?,?,?,?)",
            ("QA-MONTH-COURSE", "QA Monthly Course", "KIDS", 12, "Theo tháng", 1200000, "Khóa"),
        ).lastrowid
        self.service.db.commit()
        entry = next(row for row in self.service.finance_contract_catalog(self.actor) if row["course_id"] == course_id)
        self.assertEqual((entry["unit"], entry["unit_price"], entry["default_quantity"]), ("Tháng", 1200000, 1))

    def test_deactivated_course_cannot_start_new_contract_but_historical_link_survives(self) -> None:
        contract = self.service.add_finance_contract(self.actor, self.contract_payload("HD-QA-COURSE-02"))
        self.service.db.execute("UPDATE courses SET active=0 WHERE id=?", (self.course_id,))
        self.service.db.commit()

        self.assertFalse(any(row["id"] == f"COURSE:{self.course_id}" for row in self.service.finance_contract_catalog(self.actor)))
        updated = self.service.update_finance_contract(self.actor, contract["id"], {"version": contract["version"], "note": "Historical course preserved"})
        self.assertEqual(updated["course_id"], self.course_id)
        self.assertEqual(updated["note"], "Historical course preserved")
        with self.assertRaises(AppError):
            self.service.add_finance_contract(self.actor, self.contract_payload("HD-QA-COURSE-INACTIVE"))

    def test_catalog_items_are_validated_and_must_match_the_selected_course(self) -> None:
        other_course_id = self.service.db.execute(
            "INSERT INTO courses(code,name,level,sessions_count,fee_method,fee,unit) VALUES(?,?,?,?,?,?,?)",
            ("QA-OTHER-COURSE", "QA Other Course", "KIDS", 12, "COURSE", 4200000, "Khóa"),
        ).lastrowid
        item_id = self.service.db.execute(
            "INSERT INTO finance_catalog_items(item_code,item_type,name,course_id,unit,unit_price,sessions,status) VALUES(?,?,?,?,?,?,?,?)",
            ("QA-COURSE-ITEM", "COURSE", "QA Course Item", self.course_id, "Khóa", 8400000, 24, "ACTIVE"),
        ).lastrowid
        inactive_item_id = self.service.db.execute(
            "INSERT INTO finance_catalog_items(item_code,item_type,name,unit_price,status) VALUES(?,?,?,?,?)",
            ("QA-INACTIVE-ITEM", "PRODUCT", "QA Inactive Item", 1000, "INACTIVE"),
        ).lastrowid
        self.service.db.commit()

        mismatch = self.contract_payload("HD-QA-COURSE-MISMATCH")
        mismatch.update({"item_id": str(item_id), "course_id": str(other_course_id)})
        with self.assertRaises(AppError):
            self.service.add_finance_contract(self.actor, mismatch)

        inactive = self.contract_payload("HD-QA-COURSE-INACTIVE-ITEM")
        inactive.update({"item_id": str(inactive_item_id), "course_id": ""})
        with self.assertRaises(AppError):
            self.service.add_finance_contract(self.actor, inactive)

        linked = self.contract_payload("HD-QA-COURSE-ITEM")
        linked.update({"item_id": str(item_id), "course_id": ""})
        contract = self.service.add_finance_contract(self.actor, linked)
        self.assertEqual(contract["item_id"], item_id)
        self.assertEqual(contract["course_id"], self.course_id)
        self.service.db.execute("UPDATE finance_catalog_items SET status='INACTIVE' WHERE id=?", (item_id,))
        self.service.db.commit()
        updated = self.service.update_finance_contract(self.actor, contract["id"], {"version": contract["version"], "note": "Keep historical item and course"})
        self.assertEqual(updated["item_id"], item_id)
        self.assertEqual(updated["course_id"], self.course_id)


if __name__ == "__main__":
    unittest.main()
