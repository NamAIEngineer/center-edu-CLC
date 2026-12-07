from __future__ import annotations

import json
import tempfile
import unittest
from pathlib import Path

from app import AppError, CenterEduService


class FinanceContractSectionsTests(unittest.TestCase):
    def setUp(self) -> None:
        self.tmp = tempfile.TemporaryDirectory(prefix="finance-contract-sections-")
        self.service = CenterEduService(Path(self.tmp.name) / "isolated.sqlite3")
        self.actor = self.service.db.execute("SELECT * FROM users WHERE role='ADMIN' ORDER BY id LIMIT 1").fetchone()
        self.student_id = int(self.service.db.execute("SELECT id FROM students ORDER BY id LIMIT 1").fetchone()["id"])
        self.course_a = int(self.service.db.execute(
            "INSERT INTO courses(code,name,level,sessions_count,fee_method,fee,unit) VALUES(?,?,?,?,?,?,?)",
            ("QA-CONTRACT-A", "QA Contract Course A", "KIDS", 24, "COURSE", 1200000, "Buổi"),
        ).lastrowid)
        self.course_b = int(self.service.db.execute(
            "INSERT INTO courses(code,name,level,sessions_count,fee_method,fee,unit) VALUES(?,?,?,?,?,?,?)",
            ("QA-CONTRACT-B", "QA Contract Course B", "KIDS", 12, "COURSE", 500000, "Buổi"),
        ).lastrowid)
        self.class_a = int(self.service.db.execute(
            "INSERT INTO classes(course_id,code,name) VALUES(?,?,?)",
            (self.course_a, "QA-CONTRACT-CLASS-A", "QA Class A"),
        ).lastrowid)
        self.class_b = int(self.service.db.execute(
            "INSERT INTO classes(course_id,code,name) VALUES(?,?,?)",
            (self.course_b, "QA-CONTRACT-CLASS-B", "QA Class B"),
        ).lastrowid)
        self.item_b = int(self.service.db.execute(
            "INSERT INTO finance_catalog_items(item_code,item_type,name,course_id,unit,unit_price,sessions,status) VALUES(?,?,?,?,?,?,?,?)",
            ("QA-CONTRACT-ITEM-B", "COURSE", "QA Contract Item B", self.course_b, "Buổi", 500000, 12, "ACTIVE"),
        ).lastrowid)
        self.service.db.commit()

    def tearDown(self) -> None:
        self.service.db.close()
        self.tmp.cleanup()

    def line(self, item: str, *, quantity: int, unit_price: int, discount: int = 0, class_id: int | None = None) -> dict[str, object]:
        return {
            "catalog_item_id": item,
            "class_id": class_id,
            "quantity": quantity,
            "unit_price": unit_price,
            "discount": discount,
        }

    def payload(self, code: str) -> dict[str, object]:
        return {
            "contract_code": code,
            "customer_type": "STUDENT",
            "student_id": self.student_id,
            "created_date": "2026-12-07",
            "lines": [
                self.line(f"COURSE:{self.course_a}", quantity=8, unit_price=100000, discount=50000, class_id=self.class_a),
                self.line(str(self.item_b), quantity=2, unit_price=500000, class_id=self.class_b),
            ],
            "direct_discount": 100000,
            "paid_amount": 250000,
            "due_dates": [
                {"due_date": "2026-12-15", "amount": 700000, "note": "Đợt 1"},
                {"due_date": "2027-01-15", "amount": 650000, "note": "Đợt 2"},
            ],
        }

    def create_promotion(
        self, code: str, name: str, *, discount_type: str = "VND",
        discount_value: int = 0, status: str = "Hoạt động",
        start_date: str = "2026-01-01", end_date: str = "2027-01-01",
        apply_type: str = "Tất cả gói và khóa", gifts: list[int] | None = None,
        gift_value: int = 0,
    ) -> int:
        data = {
            "code": code, "name": name, "discount_type": discount_type,
            "discount_value": discount_value, "status": status,
            "start_date": start_date, "end_date": end_date,
            "apply_type": apply_type, "item_detail": gifts or [],
            "total_price_item": gift_value,
        }
        return int(self.service.db.execute(
            "INSERT INTO generated_screen_records(route,data_json) VALUES(?,?)",
            ("/crm/discount", json.dumps(data, ensure_ascii=False)),
        ).lastrowid)

    def test_multiple_lines_schedule_and_server_calculated_balance_persist(self) -> None:
        contract = self.service.add_finance_contract(self.actor, self.payload("HD-QA-SECTIONS-01"))

        self.assertEqual(contract["total_amount"], 1650000)
        self.assertEqual(contract["paid_amount"], 250000)
        self.assertEqual(contract["debt_amount"], 1400000)
        self.assertEqual(contract["course_id"], self.course_a)
        self.assertEqual(contract["class_id"], self.class_a)
        self.assertEqual(contract["package_name"], "QA Contract Course A")
        detail = self.service.finance_contract_detail(self.actor, contract["id"])
        self.assertEqual(len(detail["lines"]), 2)
        self.assertEqual([line["amount"] for line in detail["lines"]], [750000, 1000000])
        self.assertEqual([line["course_name"] for line in detail["lines"]], ["QA Contract Course A", "QA Contract Course B"])
        self.assertEqual([due["amount"] for due in detail["due_dates"]], [700000, 650000])

    def test_client_total_cannot_override_line_calculation(self) -> None:
        payload = self.payload("HD-QA-SECTIONS-02")
        payload["total_amount"] = 1
        contract = self.service.add_finance_contract(self.actor, payload)
        self.assertEqual(contract["total_amount"], 1650000)

    def test_rejects_wrong_class_excessive_discount_and_schedule_over_balance(self) -> None:
        wrong_class = self.payload("HD-QA-SECTIONS-03")
        wrong_class["lines"] = [self.line(f"COURSE:{self.course_a}", quantity=1, unit_price=100000, class_id=self.class_b)]
        wrong_class["due_dates"] = []
        with self.assertRaises(AppError):
            self.service.add_finance_contract(self.actor, wrong_class)

        excessive_discount = self.payload("HD-QA-SECTIONS-04")
        excessive_discount["lines"] = [self.line(f"COURSE:{self.course_a}", quantity=1, unit_price=100000, discount=100001)]
        excessive_discount["due_dates"] = []
        excessive_discount["paid_amount"] = 0
        with self.assertRaises(AppError):
            self.service.add_finance_contract(self.actor, excessive_discount)

        excessive_schedule = self.payload("HD-QA-SECTIONS-05")
        excessive_schedule["due_dates"] = [{"due_date": "2026-12-15", "amount": 1400001}]
        with self.assertRaises(AppError):
            self.service.add_finance_contract(self.actor, excessive_schedule)

    def test_edit_replaces_sections_but_status_only_update_preserves_them(self) -> None:
        contract = self.service.add_finance_contract(self.actor, self.payload("HD-QA-SECTIONS-06"))
        changed = self.service.update_finance_contract(self.actor, contract["id"], {"version": contract["version"], "contract_status": "COMPLETED"})
        detail = self.service.finance_contract_detail(self.actor, contract["id"])
        self.assertEqual(changed["total_amount"], 1650000)
        self.assertEqual(len(detail["lines"]), 2)
        self.assertEqual(len(detail["due_dates"]), 2)

        update_payload = {
            "version": changed["version"],
            "lines": [self.line(f"COURSE:{self.course_a}", quantity=4, unit_price=100000, class_id=self.class_a)],
            "paid_amount": 0,
            "direct_discount": 0,
            "due_dates": [{"due_date": "2027-02-01", "amount": 400000}],
        }
        updated = self.service.update_finance_contract(self.actor, contract["id"], update_payload)
        updated_detail = self.service.finance_contract_detail(self.actor, contract["id"])
        self.assertEqual(updated["total_amount"], 400000)
        self.assertEqual(updated["debt_amount"], 400000)
        self.assertEqual(len(updated_detail["lines"]), 1)
        self.assertEqual(len(updated_detail["due_dates"]), 1)

    def test_fixed_and_percentage_promotions_stack_additively_and_persist(self) -> None:
        fixed_id = self.create_promotion("QA-FIXED", "QA fixed offer", discount_value=500000, gifts=[1], gift_value=25000)
        percent_id = self.create_promotion("QA-PERCENT", "QA percent offer", discount_type="%", discount_value=10)
        payload = self.payload("HD-QA-PROMOTIONS-01")
        payload["lines"] = [self.line(f"COURSE:{self.course_a}", quantity=10, unit_price=100000, discount=100000, class_id=self.class_a)]
        payload["promotion_ids"] = [fixed_id, percent_id]
        payload["direct_discount"] = 100000
        payload["paid_amount"] = 50000
        payload["due_dates"] = [{"due_date": "2026-12-15", "amount": 160000}]

        contract = self.service.add_finance_contract(self.actor, payload)
        self.assertEqual(contract["total_amount"], 210000)
        self.assertEqual(contract["paid_amount"], 50000)
        self.assertEqual(contract["debt_amount"], 160000)
        detail = self.service.finance_contract_detail(self.actor, contract["id"])
        self.assertEqual(detail["promotion_discount"], 590000)
        self.assertEqual([row["promotion_id"] for row in detail["promotions"]], [fixed_id, percent_id])
        self.assertEqual([row["applied_discount"] for row in detail["promotions"]], [500000, 90000])
        self.assertEqual(detail["promotions"][0]["gift_count"], 1)
        self.assertEqual(detail["promotions"][0]["gift_value"], 25000)
        self.assertEqual(
            [row["id"] for row in self.service.finance_contracts(self.actor, discount_id=str(percent_id))],
            [contract["id"]],
        )

        updated = self.service.update_finance_contract(self.actor, contract["id"], {
            "version": contract["version"],
            "lines": payload["lines"], "direct_discount": 100000, "paid_amount": 50000,
            "due_dates": [{"due_date": "2026-12-15", "amount": 160000}],
        })
        self.assertEqual(updated["total_amount"], 210000)
        self.assertEqual(len(self.service.finance_contract_detail(self.actor, contract["id"])["promotions"]), 2)

        cleared = self.service.update_finance_contract(self.actor, contract["id"], {
            "version": updated["version"],
            "lines": payload["lines"], "promotion_ids": [], "direct_discount": 100000,
            "paid_amount": 50000, "due_dates": [{"due_date": "2026-12-15", "amount": 160000}],
        })
        self.assertEqual(cleared["total_amount"], 800000)
        self.assertEqual(self.service.finance_contract_detail(self.actor, contract["id"])["promotions"], [])

    def test_percentage_promotion_uses_half_up_vnd_rounding(self) -> None:
        promotion_id = self.create_promotion("QA-HALF-UP", "QA half-up", discount_type="%", discount_value=10)
        payload = self.payload("HD-QA-PROMOTIONS-ROUND")
        payload["lines"] = [self.line(f"COURSE:{self.course_a}", quantity=1, unit_price=5, class_id=self.class_a)]
        payload["promotion_ids"] = [promotion_id]
        payload["direct_discount"] = 0
        payload["paid_amount"] = 0
        payload["due_dates"] = []
        contract = self.service.add_finance_contract(self.actor, payload)
        self.assertEqual(contract["total_amount"], 4)
        self.assertEqual(self.service.finance_contract_detail(self.actor, contract["id"])["promotions"][0]["applied_discount"], 1)

    def test_legacy_single_discount_metadata_survives_line_edits_without_promotion_selection(self) -> None:
        promotion_id = self.create_promotion("QA-LEGACY", "QA legacy", discount_value=500000)
        payload = self.payload("HD-QA-PROMOTIONS-LEGACY")
        payload["lines"] = [self.line(f"COURSE:{self.course_a}", quantity=9, unit_price=100000, class_id=self.class_a)]
        payload["direct_discount"] = 0
        payload["paid_amount"] = 0
        payload["due_dates"] = []
        payload["discount_id"] = promotion_id
        payload["discount_code"] = "QA-LEGACY"
        contract = self.service.add_finance_contract(self.actor, payload)
        self.assertEqual(contract["discount_id"], promotion_id)
        self.assertEqual(contract["total_amount"], 900000)

        updated = self.service.update_finance_contract(self.actor, contract["id"], {
            "version": contract["version"],
            "lines": payload["lines"], "direct_discount": 0, "paid_amount": 0, "due_dates": [],
        })
        self.assertEqual(updated["discount_id"], promotion_id)
        self.assertEqual(updated["discount_code"], "QA-LEGACY")

    def test_rejects_inactive_expired_scoped_and_excessive_promotions(self) -> None:
        payload = self.payload("HD-QA-PROMOTIONS-02")
        payload["lines"] = [self.line(f"COURSE:{self.course_a}", quantity=9, unit_price=100000, class_id=self.class_a)]
        payload["direct_discount"] = 0
        payload["paid_amount"] = 0
        payload["due_dates"] = []

        bad_offers = [
            self.create_promotion("QA-INACTIVE", "QA inactive", status="Tạm khóa", discount_value=1000),
            self.create_promotion("QA-EXPIRED", "QA expired", discount_value=1000, end_date="2026-01-01"),
            self.create_promotion("QA-SCOPED", "QA scoped", discount_value=1000, apply_type="Chỉ gói và khóa cụ thể"),
            self.create_promotion("QA-OVER", "QA over total", discount_value=950000),
        ]
        for index, promotion_id in enumerate(bad_offers):
            candidate = dict(payload)
            candidate["contract_code"] = f"HD-QA-PROMOTIONS-BAD-{index}"
            candidate["promotion_ids"] = [promotion_id]
            with self.subTest(promotion_id=promotion_id), self.assertRaises(AppError):
                self.service.add_finance_contract(self.actor, candidate)

    def test_line_update_cannot_leave_existing_schedule_above_new_debt(self) -> None:
        contract = self.service.add_finance_contract(self.actor, self.payload("HD-QA-SECTIONS-07"))
        with self.assertRaises(AppError):
            self.service.update_finance_contract(self.actor, contract["id"], {
                "lines": [self.line(f"COURSE:{self.course_a}", quantity=4, unit_price=100000, class_id=self.class_a)],
                "paid_amount": 0,
            })


if __name__ == "__main__":
    unittest.main()
