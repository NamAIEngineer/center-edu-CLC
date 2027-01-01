from __future__ import annotations

import json
import sqlite3
import tempfile
import unittest
from pathlib import Path

from app import AppError, CenterEduService, connect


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
        self.packet = int(self.service.db.execute(
            "INSERT INTO finance_catalog_items(item_code,item_type,name,unit,unit_price,sessions,status) VALUES(?,?,?,?,?,?,?)",
            ("QA-CONTRACT-PACKET", "PACKET", "QA Contract Packet", "Gói", 200000, 1, "ACTIVE"),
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
        start_date: str = "2026-01-01", end_date: str = "2099-12-31",
        apply_type: str = "Tất cả gói và khóa", gifts: list[int] | None = None,
        gift_value: int = 0, exception_courses: list[int] | None = None,
        exception_packets: list[int] | None = None, specification_courses: list[int] | None = None,
        specification_packets: list[int] | None = None,
    ) -> int:
        data = {
            "code": code, "name": name, "discount_type": discount_type,
            "discount_value": discount_value, "status": status,
            "start_date": start_date, "end_date": end_date,
            "apply_type": apply_type, "item_detail": gifts or [],
            "total_price_item": gift_value,
            "apply_exception_course": exception_courses or [],
            "apply_exception_packet": exception_packets or [],
            "apply_specification_course": specification_courses or [],
            "apply_specification_packet": specification_packets or [],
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

    def test_rejects_inactive_expired_and_excessive_promotions(self) -> None:
        payload = self.payload("HD-QA-PROMOTIONS-02")
        payload["lines"] = [self.line(f"COURSE:{self.course_a}", quantity=9, unit_price=100000, class_id=self.class_a)]
        payload["direct_discount"] = 0
        payload["paid_amount"] = 0
        payload["due_dates"] = []

        bad_offers = [
            self.create_promotion("QA-INACTIVE", "QA inactive", status="Tạm khóa", discount_value=1000),
            self.create_promotion("QA-EXPIRED", "QA expired", discount_value=1000, end_date="2026-01-01"),
            self.create_promotion("QA-OVER", "QA over total", discount_value=950000),
        ]
        for index, promotion_id in enumerate(bad_offers):
            candidate = dict(payload)
            candidate["contract_code"] = f"HD-QA-PROMOTIONS-BAD-{index}"
            candidate["promotion_ids"] = [promotion_id]
            with self.subTest(promotion_id=promotion_id), self.assertRaises(AppError):
                self.service.add_finance_contract(self.actor, candidate)

    def test_scoped_promotions_apply_only_to_selected_course_and_packet_lines_and_snapshot_on_reopen(self) -> None:
        all_except = self.create_promotion(
            "QA-EXCEPT-SCOPE", "QA except scope", discount_type="%", discount_value=10,
            apply_type="Tất cả gói và khóa học ngoại trừ",
            exception_courses=[self.course_a], exception_packets=[self.packet],
        )
        specific = self.create_promotion(
            "QA-SPECIFIC-SCOPE", "QA specific scope", discount_type="%", discount_value=10,
            apply_type="Chỉ gói và khóa cụ thể",
            specification_courses=[self.course_a], specification_packets=[self.packet],
        )
        scoped_lines = [
            self.line(f"COURSE:{self.course_a}", quantity=8, unit_price=100000, discount=50000, class_id=self.class_a),
            self.line(str(self.item_b), quantity=2, unit_price=500000, class_id=self.class_b),
            self.line(str(self.packet), quantity=1, unit_price=200000),
        ]

        except_payload = self.payload("HD-QA-PROMOTIONS-EXCEPT-SCOPE")
        except_payload.update({"lines": scoped_lines, "promotion_ids": [all_except], "direct_discount": 0, "paid_amount": 0, "due_dates": []})
        except_contract = self.service.add_finance_contract(self.actor, except_payload)
        except_detail = self.service.finance_contract_detail(self.actor, except_contract["id"])
        self.assertEqual(except_detail["promotions"][0]["applied_discount"], 100000)
        self.assertEqual(except_contract["total_amount"], 1850000)
        self.assertEqual(except_detail["promotions"][0]["scope"]["apply_exception_course"], [self.course_a])
        self.assertEqual(except_detail["promotions"][0]["scope"]["apply_exception_packet"], [self.packet])

        specific_payload = self.payload("HD-QA-PROMOTIONS-SPECIFIC-SCOPE")
        specific_payload.update({"lines": scoped_lines, "promotion_ids": [specific], "direct_discount": 0, "paid_amount": 0, "due_dates": []})
        specific_contract = self.service.add_finance_contract(self.actor, specific_payload)
        specific_detail = self.service.finance_contract_detail(self.actor, specific_contract["id"])
        self.assertEqual(specific_detail["promotions"][0]["applied_discount"], 95000)
        self.assertEqual(specific_contract["total_amount"], 1855000)
        self.assertEqual(specific_detail["promotions"][0]["scope"]["apply_specification_course"], [self.course_a])
        self.assertEqual(specific_detail["promotions"][0]["scope"]["apply_specification_packet"], [self.packet])

        source = self.service.db.execute(
            "SELECT data_json FROM generated_screen_records WHERE id=?", (specific,),
        ).fetchone()
        changed_source = json.loads(source["data_json"])
        changed_source["apply_specification_course"] = [self.course_b]
        changed_source["apply_specification_packet"] = []
        self.service.db.execute(
            "UPDATE generated_screen_records SET data_json=? WHERE id=?",
            (json.dumps(changed_source, ensure_ascii=False), specific),
        )
        self.service.db.commit()
        reopened = self.service.update_finance_contract(self.actor, specific_contract["id"], {
            "version": specific_contract["version"], "lines": scoped_lines,
            "direct_discount": 0, "paid_amount": 0, "due_dates": [],
        })
        reopened_detail = self.service.finance_contract_detail(self.actor, specific_contract["id"])
        self.assertEqual(reopened["total_amount"], 1855000)
        self.assertEqual(reopened_detail["promotions"][0]["applied_discount"], 95000)
        self.assertEqual(reopened_detail["promotions"][0]["scope"]["apply_specification_course"], [self.course_a])

    def test_scoped_promotion_rejects_empty_or_unknown_course_and_packet_selections(self) -> None:
        base = {
            "code": "QA-INVALID-SCOPE", "name": "QA invalid scope", "start_date": "2026-01-01",
            "apply_type": "Chỉ gói và khóa cụ thể",
        }
        with self.assertRaises(AppError):
            self.service._normalize_crm_discount_data(base)
        with self.assertRaises(AppError):
            self.service._normalize_crm_discount_data({**base, "apply_specification_course": [999999]})
        with self.assertRaises(AppError):
            self.service._normalize_crm_discount_data({
                **base, "apply_specification_packet": [self.course_a],
            })

    def test_promotion_center_defaults_only_when_omitted_and_rejects_empty_or_unknown_center(self) -> None:
        base = {"code": "QA-CENTER", "name": "QA center offer", "start_date": "2026-01-01"}
        normalized = self.service._normalize_crm_discount_data(base)
        self.assertEqual(normalized["center_name"], "Center EDU")
        with self.assertRaises(AppError):
            self.service._normalize_crm_discount_data({**base, "center_name": ""})
        with self.assertRaises(AppError):
            self.service._normalize_crm_discount_data({**base, "center_name": "QA unknown center"})

    def test_existing_contract_promotion_rows_upgrade_with_empty_scope_snapshot(self) -> None:
        with tempfile.TemporaryDirectory(prefix="finance-promotion-schema-upgrade-") as old_tmp:
            db_path = Path(old_tmp) / "legacy.sqlite3"
            legacy = sqlite3.connect(db_path)
            legacy.execute(
                "CREATE TABLE finance_contract_promotions ("
                "id INTEGER PRIMARY KEY,contract_id INTEGER NOT NULL,promotion_id INTEGER,"
                "promotion_code TEXT NOT NULL DEFAULT '',promotion_name TEXT NOT NULL,"
                "discount_type TEXT NOT NULL,discount_value REAL NOT NULL,applied_discount INTEGER NOT NULL,"
                "gift_count INTEGER NOT NULL DEFAULT 0,gift_value INTEGER NOT NULL DEFAULT 0,"
                "apply_type TEXT NOT NULL DEFAULT '',position INTEGER NOT NULL)"
            )
            legacy.execute(
                "INSERT INTO finance_contract_promotions(contract_id,promotion_name,discount_type,discount_value,applied_discount,position) "
                "VALUES(1,'Legacy offer','VND',100,100,0)"
            )
            legacy.commit()
            legacy.close()

            upgraded = connect(db_path)
            try:
                columns = {row[1] for row in upgraded.execute("PRAGMA table_info(finance_contract_promotions)")}
                scope_json = upgraded.execute(
                    "SELECT scope_json FROM finance_contract_promotions WHERE promotion_name='Legacy offer'"
                ).fetchone()[0]
                self.assertIn("scope_json", columns)
                self.assertEqual(scope_json, "{}")
            finally:
                upgraded.close()

    def test_line_update_cannot_leave_existing_schedule_above_new_debt(self) -> None:
        contract = self.service.add_finance_contract(self.actor, self.payload("HD-QA-SECTIONS-07"))
        with self.assertRaises(AppError):
            self.service.update_finance_contract(self.actor, contract["id"], {
                "lines": [self.line(f"COURSE:{self.course_a}", quantity=4, unit_price=100000, class_id=self.class_a)],
                "paid_amount": 0,
            })


if __name__ == "__main__":
    unittest.main()
