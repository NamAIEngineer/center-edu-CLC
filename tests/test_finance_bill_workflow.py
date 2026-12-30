"""Invoice line, payment, and due-date persistence on a disposable production DB."""
from __future__ import annotations

import os
import shutil
import sqlite3
import subprocess
import tempfile
import threading
import unittest
from pathlib import Path
from unittest.mock import patch

from app import connect, create_server
from modules.seed_quality import sanitize_payload
from test_app import ApiClient


class FinanceBillWorkflowTests(unittest.TestCase):
    def setUp(self) -> None:
        self.tmp = tempfile.TemporaryDirectory(prefix="center-edu-invoice-")
        self.env = patch.dict(os.environ, {"CENTER_EDU_ADMIN_PASSWORD": "test-invoice-admin-password"})
        self.env.start()
        self.server = create_server(Path(self.tmp.name) / "production.sqlite3", "127.0.0.1", 0, production=True)
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        self.thread.start()
        self.admin = ApiClient(self.server)
        self.assertEqual(self.admin.request("POST", "/api/auth/login", {
            "login": "admin", "password": "test-invoice-admin-password",
        })[0], 200)
        branch = self.admin.request("POST", "/api/branch-manager/branches", {
            "code": "INVOICE-CENTER", "name": "Invoice Center",
        })
        self.assertEqual(branch[0], 201, branch)
        self.branch_id = branch[1]["data"]["id"]
        student = self.admin.request("POST", "/api/students", {
            "student_code": "INV-STUDENT-1", "full_name": "Invoice Student",
            "email": "invoice-student@example.test", "phone": "0912345678",
            "parent1_name": "Invoice Guardian One", "parent1_phone": "0987654321",
            "parent1_email": "guardian-one@example.test", "parent2_name": "Invoice Guardian Two",
            "parent2_phone": "0900000002", "parent2_email": "guardian-two@example.test",
            "branch_id": self.branch_id,
        })
        self.assertEqual(student[0], 201, student)
        self.student_id = student[1]["data"]["id"]

    def tearDown(self) -> None:
        self.server.shutdown()
        self.server.server_close()
        self.server.service.close()
        self.env.stop()
        self.tmp.cleanup()

    def payload(self) -> dict:
        return {
            "invoice_code": "INV-STRUCTURED-1", "invoice_date": "2026-11-29",
            "customer_type": "STUDENT", "customer_id": self.student_id,
            "lines": [
                {"description": "Học phí", "quantity": 2, "unit_price": 500000, "discount": 100000},
                {"description": "Phí test", "quantity": 1, "unit_price": 50000},
            ],
            "payments": [{"method": "cash", "amount": 300000}, {"method": "bank_transfer", "amount": 200000}],
            "due_dates": [{"due_date": "2026-12-15", "amount": 450000, "note": "Đợt sau"}],
        }

    def test_create_edit_and_reload_invoice_sections(self) -> None:
        status, response = self.admin.request("POST", "/api/finance/bills", self.payload())
        self.assertEqual(status, 201, response)
        bill = response["data"]
        self.assertEqual((bill["customer_name"], bill["total_amount"], bill["payment_amount"], bill["payment_method"]),
                         ("Invoice Student", 950000, 500000, "MIXED"))
        creator_value = str(bill.get("created_by") or "").strip()
        if creator_value.isdigit():
            expected_creator = self.server.service.db.execute(
                "SELECT full_name FROM users WHERE id=?", (int(creator_value),)
            ).fetchone()["full_name"]
        else:
            expected_creator = creator_value
        expected_creator = sanitize_payload({"full_name": expected_creator}).get("full_name", expected_creator)
        self.assertEqual(bill["created_by_name"], expected_creator)
        self.assertEqual(bill["customer_contact"], {
            "phone": "0912345678", "email": "invoice-student@example.test",
            "parents": [
                {"name": "Invoice Guardian One", "phone": "0987654321", "email": "guardian-one@example.test"},
                {"name": "Invoice Guardian Two", "phone": "0900000002", "email": "guardian-two@example.test"},
            ],
        })
        self.assertEqual(len(bill["lines"]), 2)
        self.assertEqual(len(bill["payments"]), 2)
        self.assertEqual(len(bill["due_dates"]), 1)
        bill_id = bill["id"]
        saved = self.admin.request("GET", f"/api/finance/bills/{bill_id}")
        self.assertEqual(saved[0], 200, saved)
        self.assertEqual(saved[1]["data"]["lines"][0]["amount"], 900000)
        self.assertEqual(saved[1]["data"]["due_dates"][0]["amount"], 450000)

        update = self.payload()
        update.update({"version": bill["version"], "full_body": True})
        update["lines"] = [{"description": "Học phí mới", "quantity": 1, "unit_price": 600000}]
        update["payments"] = [{"method": "vnpay", "amount": 250000}]
        update["due_dates"] = [{"due_date": "2026-12-20", "amount": 350000}]
        status, response = self.admin.request("POST", f"/api/finance/bills/{bill_id}", update)
        self.assertEqual(status, 200, response)
        self.assertEqual((response["data"]["total_amount"], response["data"]["payment_amount"]), (600000, 250000))
        self.assertEqual(len(response["data"]["lines"]), 1)
        self.assertEqual(response["data"]["payments"][0]["method"], "vnpay")
        self.assertEqual(self.admin.request("POST", f"/api/finance/bills/{bill_id}", update)[0], 409)
        self.assertEqual(self.server.service.db.execute("SELECT COUNT(*) FROM finance_bill_lines WHERE bill_id=?", (bill_id,)).fetchone()[0], 1)

    def test_invoice_must_use_explicit_confirmation_action_to_count_receipt(self) -> None:
        status, response = self.admin.request("POST", "/api/finance/bills", {
            "invoice_code": "INV-APPROVAL-ONCE", "invoice_date": "2026-12-24",
            "customer_name": "Invoice Approval QA", "total_amount": 500000,
            "payment_amount": 200000, "confirmation_status": "CONFIRMED",
        })
        self.assertEqual(status, 400, response)
        self.assertEqual(response["error"]["code"], "INVOICE_CONFIRMATION_REQUIRED")

        status, response = self.admin.request("POST", "/api/finance/bills", {
            "invoice_code": "INV-APPROVAL-ONCE", "invoice_date": "2026-12-24",
            "customer_name": "Invoice Approval QA", "total_amount": 500000,
            "payment_amount": 200000,
        })
        self.assertEqual(status, 201, response)
        bill = response["data"]
        update_status, update = self.admin.request("POST", f"/api/finance/bills/{bill['id']}", {
            "invoice_code": bill["invoice_code"], "confirmation_status": "CONFIRMED", "version": bill["version"],
        })
        self.assertEqual(update_status, 409, update)
        self.assertEqual(self.admin.request("GET", f"/api/finance/bills/{bill['id']}")[1]["data"]["confirmation_status"], "PENDING")

        confirm_status, confirmed = self.admin.request("POST", f"/api/finance/bills/{bill['id']}/confirm", {})
        self.assertEqual(confirm_status, 200, confirmed)
        self.assertEqual(confirmed["data"]["payment_amount"], 200000)
        repeat_status, repeated = self.admin.request("POST", f"/api/finance/bills/{bill['id']}/confirm", {})
        self.assertEqual(repeat_status, 200, repeated)
        self.assertEqual(repeated["data"]["payment_amount"], 200000, "repeating approval must not record the same receipt twice")

    def test_sale_can_read_invoice_contacts_but_cannot_change_invoice(self) -> None:
        status, response = self.admin.request("POST", "/api/finance/bills", self.payload())
        self.assertEqual(status, 201, response)
        bill_id = response["data"]["id"]
        status, staff = self.admin.request("POST", "/api/staff", {
            "fullname": "Invoice Sale QA", "username": "invoice_sale_qa",
            "email": "invoice-sale-qa@example.test", "password": "InvoiceSalePassword123",
            "branch_id": self.branch_id, "roles": ["Nhân viên sale"],
        })
        self.assertEqual(status, 201, staff)
        sale = ApiClient(self.server)
        self.assertEqual(sale.request("POST", "/api/auth/login", {
            "login": "invoice_sale_qa", "password": "InvoiceSalePassword123",
        })[0], 200)
        status, detail = sale.request("GET", f"/api/finance/bills/{bill_id}")
        self.assertEqual(status, 200, detail)
        self.assertEqual(detail["data"]["customer_contact"]["phone"], "0912345678")
        self.assertEqual(detail["data"]["customer_contact"]["parents"][0]["name"], "Invoice Guardian One")
        self.assertEqual(sale.request("POST", f"/api/finance/bills/{bill_id}", {"note": "blocked"})[0], 403)

        status, staff = self.admin.request("POST", "/api/staff", {
            "fullname": "Invoice Training QA", "username": "invoice_training_qa",
            "email": "invoice-training-qa@example.test", "password": "InvoiceTrainingPassword123",
            "branch_id": self.branch_id, "roles": ["Quản lý đào tạo"],
        })
        self.assertEqual(status, 201, staff)
        training = ApiClient(self.server)
        self.assertEqual(training.request("POST", "/api/auth/login", {
            "login": "invoice_training_qa", "password": "InvoiceTrainingPassword123",
        })[0], 200)
        self.assertEqual(training.request("GET", f"/api/finance/bills/{bill_id}")[0], 403)

    def test_course_and_inventory_sources_persist_through_invoice_edit(self) -> None:
        course_status, course_response = self.admin.request("POST", "/api/courses", {
            "code": "INVOICE-LINKED-COURSE", "name": "Invoice Linked Course", "level": "A1",
            "sessions_count": 8, "hours": 12, "fee_method": "Theo khóa", "fee": 500000, "unit": "Khóa",
        })
        self.assertEqual(course_status, 201, course_response)
        course_id = course_response["data"]["id"]
        item_status, item_response = self.admin.request("POST", "/api/finance/items", {
            "code": "INVOICE-BOOK-1", "fullname": "Invoice Course Book", "category": "Học liệu",
            "branch": "Invoice Center", "unit": "quyển", "quantity": 4, "sale_price": 75000,
            "status": "Hoạt động",
        })
        self.assertEqual(item_status, 201, item_response)
        item_id = item_response["data"]["id"]

        payload = self.payload()
        payload.update({"invoice_code": "INV-COURSE-STOCK-1", "lines": [
            {"course_id": course_id, "description": "Invoice Linked Course", "quantity": 1, "unit_price": 500000},
            {"inventory_item_id": item_id, "description": "Invoice Course Book", "quantity": 1, "unit_price": 75000},
        ], "payments": [{"method": "cash", "amount": 100000}],
            "due_dates": [{"due_date": "2026-12-15", "amount": 400000, "note": "Đợt sau"}]})
        status, response = self.admin.request("POST", "/api/finance/bills", payload)
        self.assertEqual(status, 201, response)
        bill = response["data"]
        self.assertEqual([line["course_id"] for line in bill["lines"]], [course_id, None])
        self.assertEqual([line["inventory_item_id"] for line in bill["lines"]], [None, item_id])
        listed_bill = self.admin.request("GET", "/api/finance/bills?q=INV-COURSE-STOCK-1")[1]["data"][0]
        self.assertEqual(listed_bill["item_amount"], 75000)
        compat = dict(payload)
        compat.update({"invoice_code": "INV-COURSE-COMPAT-1", "lines": [
            {"catalog_item_id": f"COURSE:{course_id}", "description": "Invoice Linked Course", "quantity": 1, "unit_price": 500000},
        ], "payments": [], "due_dates": []})
        compat_status, compat_response = self.admin.request("POST", "/api/finance/bills", compat)
        self.assertEqual(compat_status, 201, compat_response)
        self.assertEqual(compat_response["data"]["lines"][0]["course_id"], course_id)
        pause_status, pause_response = self.admin.request("POST", f"/api/finance/items/{item_id}", {"status": "Tạm khóa"})
        self.assertEqual(pause_status, 200, pause_response)

        update = dict(payload)
        update.update({"version": bill["version"], "full_body": True})
        update["lines"] = [dict(payload["lines"][0], quantity=2), payload["lines"][1]]
        status, response = self.admin.request("POST", f"/api/finance/bills/{bill['id']}", update)
        self.assertEqual(status, 200, response)
        self.assertEqual([line["course_id"] for line in response["data"]["lines"]], [course_id, None])
        self.assertEqual([line["inventory_item_id"] for line in response["data"]["lines"]], [None, item_id])
        self.assertEqual(self.admin.request("GET", "/api/finance/bills?q=INV-COURSE-STOCK-1")[1]["data"][0]["item_amount"], 75000)
        self.assertEqual(self.admin.request("GET", f"/api/finance/bills/{bill['id']}")[1]["data"]["lines"][0]["quantity"], 2)
        new_paused = dict(payload)
        new_paused.update({"invoice_code": "INV-PAUSED-ITEM-1", "lines": [
            {"inventory_item_id": item_id, "description": "Invoice Course Book", "quantity": 1, "unit_price": 75000},
        ], "payments": [], "due_dates": []})
        self.assertEqual(self.admin.request("POST", "/api/finance/bills", new_paused)[0], 404)

        invalid = dict(payload)
        invalid.update({"version": response["data"]["version"], "full_body": True})
        invalid["lines"] = [dict(payload["lines"][0], inventory_item_id=item_id), payload["lines"][1]]
        status, _ = self.admin.request("POST", f"/api/finance/bills/{bill['id']}", invalid)
        self.assertEqual(status, 400)
        persisted = self.admin.request("GET", f"/api/finance/bills/{bill['id']}")[1]["data"]["lines"]
        self.assertEqual((persisted[0]["course_id"], persisted[0]["inventory_item_id"]), (course_id, None))

    def test_invoice_class_link_is_validated_and_persists_per_line(self) -> None:
        course_status, course_response = self.admin.request("POST", "/api/courses", {
            "code": "INV-CLASS-COURSE", "name": "Invoice Class Course", "level": "A1",
            "sessions_count": 8, "hours": 12, "fee_method": "Theo khóa", "fee": 500000, "unit": "Khóa",
            "daily_evaluation": "Đánh giá QA",
        })
        self.assertEqual(course_status, 201, course_response)
        course_id = course_response["data"]["id"]
        second_course_status, second_course_response = self.admin.request("POST", "/api/courses", {
            "code": "INV-CLASS-OTHER", "name": "Other Invoice Class Course", "level": "A1",
            "sessions_count": 8, "hours": 12, "fee_method": "Theo khóa", "fee": 500000, "unit": "Khóa",
            "daily_evaluation": "Đánh giá QA khác",
        })
        self.assertEqual(second_course_status, 201, second_course_response)
        other_course_id = second_course_response["data"]["id"]

        def create_class(code: str, linked_course_id: int) -> dict:
            status, response = self.admin.request("POST", "/api/classes", {
                "course_id": linked_course_id, "code": code, "name": code,
                "status": "OPEN",
            })
            self.assertEqual(status, 201, response)
            return response["data"]

        first_class = create_class("INV-CLASS-A", course_id)
        second_class = create_class("INV-CLASS-B", course_id)
        other_class = create_class("INV-CLASS-OTHER", other_course_id)
        available = self.admin.request("GET", "/api/finance/bill-classes")
        self.assertEqual(available[0], 200, available)
        self.assertIn(first_class["id"], [item["id"] for item in available[1]["data"]])

        payload = self.payload()
        payload.update({"invoice_code": "INV-LINKED-CLASS", "lines": [
            {"course_id": course_id, "class_id": first_class["id"], "description": "Tuition", "quantity": 1, "unit_price": 500000},
        ], "payments": [], "due_dates": []})
        status, response = self.admin.request("POST", "/api/finance/bills", payload)
        self.assertEqual(status, 201, response)
        bill = response["data"]
        self.assertEqual(bill["class_code"], first_class["code"])
        self.assertEqual((bill["lines"][0]["class_id"], bill["lines"][0]["class_code"], bill["lines"][0]["class_name"]),
                         (first_class["id"], first_class["code"], first_class["name"]))
        saved = self.admin.request("GET", f"/api/finance/bills/{bill['id']}")
        self.assertEqual(saved[0], 200, saved)
        self.assertEqual(saved[1]["data"]["lines"][0]["class_id"], first_class["id"])

        update = dict(payload)
        update.update({"version": bill["version"], "full_body": True})
        update["lines"] = [{"course_id": course_id, "class_id": second_class["id"],
                             "description": "Tuition", "quantity": 1, "unit_price": 500000}]
        status, response = self.admin.request("POST", f"/api/finance/bills/{bill['id']}", update)
        self.assertEqual(status, 200, response)
        self.assertEqual(response["data"]["class_code"], second_class["code"])
        self.assertEqual(response["data"]["lines"][0]["class_id"], second_class["id"])

        invalid = dict(update)
        invalid.update({"version": response["data"]["version"]})
        invalid["lines"] = [{"course_id": course_id, "class_id": other_class["id"],
                              "description": "Tuition", "quantity": 1, "unit_price": 500000}]
        status, rejected = self.admin.request("POST", f"/api/finance/bills/{bill['id']}", invalid)
        self.assertEqual(status, 400, rejected)
        after_rejection = self.admin.request("GET", f"/api/finance/bills/{bill['id']}")[1]["data"]
        self.assertEqual(after_rejection["lines"][0]["class_id"], second_class["id"])

        legacy = self.payload()
        legacy.update({"invoice_code": "INV-LEGACY-CLASS", "class_code": "LEGACY-CLASS-CODE"})
        legacy_status, legacy_response = self.admin.request("POST", "/api/finance/bills", legacy)
        self.assertEqual(legacy_status, 201, legacy_response)
        legacy_bill = legacy_response["data"]
        legacy_edit = dict(legacy)
        legacy_edit.update({"version": legacy_bill["version"], "full_body": True, "class_selection_touched": False,
                            "class_code": "", "lines": [dict(line, class_id=None) for line in legacy["lines"]]})
        kept = self.admin.request("POST", f"/api/finance/bills/{legacy_bill['id']}", legacy_edit)
        self.assertEqual(kept[0], 200, kept)
        self.assertEqual(kept[1]["data"]["class_code"], "LEGACY-CLASS-CODE")
        legacy_edit.update({"version": kept[1]["data"]["version"], "class_selection_touched": True})
        cleared = self.admin.request("POST", f"/api/finance/bills/{legacy_bill['id']}", legacy_edit)
        self.assertEqual(cleared[0], 200, cleared)
        self.assertEqual(cleared[1]["data"]["class_code"], "")

    @unittest.skipUnless(shutil.which("node"), "Node.js is needed for the invoice browser flow")
    def test_browser_invoice_class_create_view_and_reload(self) -> None:
        script = Path(__file__).parent / "browser" / "finance-bill-workflow.mjs"
        artifact_dir = Path(os.environ.get(
            "CENTER_EDU_TEST_ARTIFACT_DIR",
            Path(__file__).parent.parent / "docs" / "qa" / "finance-print-layouts-20261226" / "screenshots",
        ))
        artifact_dir.mkdir(parents=True, exist_ok=True)
        screenshot = Path(os.environ.get("CENTER_EDU_TEST_SCREENSHOT", artifact_dir / "invoice-create-with-class.png"))
        env = os.environ.copy()
        env.update({
            "CENTER_EDU_TEST_BASE": f"http://127.0.0.1:{self.server.server_port}",
            "CENTER_EDU_TEST_PASSWORD": "test-invoice-admin-password",
            "CENTER_EDU_TEST_SCREENSHOT": str(screenshot),
            "CENTER_EDU_BILL_SUMMARY_EMPTY_SCREENSHOT": str(artifact_dir / "invoice-summary-filter-empty.png"),
            "CENTER_EDU_BILL_SUMMARY_RESET_SCREENSHOT": str(artifact_dir / "invoice-summary-filter-reset.png"),
            "CENTER_EDU_BILL_SUMMARY_MATCH_SCREENSHOT": str(artifact_dir / "invoice-summary-filter-match.png"),
        })
        env.setdefault("CENTER_EDU_INVOICE_PRINT_LAYOUT_PREFIX", str(artifact_dir / "invoice-layout"))
        result = subprocess.run(
            [shutil.which("node"), str(script)], cwd=Path(__file__).parent.parent,
            env=env, text=True, capture_output=True, timeout=120,
        )
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        self.assertIn("PASS invoice UI: EasyUp brand settings; filtered invoice summary follows no-match, reset and matching server rows", result.stdout)
        self.assertTrue(screenshot.is_file(), screenshot)
        self.assertTrue(artifact_dir.joinpath("invoice-summary-filter-empty.png").is_file())
        self.assertTrue(artifact_dir.joinpath("invoice-summary-filter-reset.png").is_file())
        self.assertTrue(artifact_dir.joinpath("invoice-summary-filter-match.png").is_file())
        self.assertTrue(screenshot.with_name(f"{screenshot.stem}-view{screenshot.suffix}").is_file())
        for suffix in ("options-mobile.png", "a5-landscape.pdf", "a4-landscape.pdf", "a4-portrait.pdf", "a4-split.pdf"):
            self.assertTrue(artifact_dir.joinpath(f"invoice-layout-{suffix}").is_file(), suffix)

    def test_invalid_financial_totals_do_not_create_or_overwrite(self) -> None:
        invalid = self.payload()
        invalid["payments"] = [{"method": "cash", "amount": 1000000}]
        status, response = self.admin.request("POST", "/api/finance/bills", invalid)
        self.assertEqual(status, 400, response)
        self.assertEqual(self.server.service.db.execute("SELECT COUNT(*) FROM finance_bills").fetchone()[0], 0)
        invalid = self.payload()
        invalid["due_dates"][0]["amount"] = 500000
        status, response = self.admin.request("POST", "/api/finance/bills", invalid)
        self.assertEqual(status, 400, response)
        self.assertEqual(response["error"]["message"], "Tổng lịch hẹn đóng tiền không được vượt quá công nợ còn lại.")
        invalid = self.payload()
        invalid["customer_id"] = 999999
        self.assertEqual(self.admin.request("POST", "/api/finance/bills", invalid)[0], 404)
        invalid = self.payload()
        invalid["payments"] = [{"method": "cash", "amount": 100}, {"method": "cash", "amount": 200}]
        self.assertEqual(self.admin.request("POST", "/api/finance/bills", invalid)[0], 400)
        invalid = self.payload()
        invalid["lines"][0]["discount"] = 1000001
        self.assertEqual(self.admin.request("POST", "/api/finance/bills", invalid)[0], 400)
        invalid = self.payload()
        invalid.pop("lines")
        self.assertEqual(self.admin.request("POST", "/api/finance/bills", invalid)[0], 400)
        self.assertEqual(self.server.service.db.execute("SELECT COUNT(*) FROM finance_bill_lines").fetchone()[0], 0)

    def test_lead_is_resolved_and_client_totals_are_ignored(self) -> None:
        status, response = self.admin.request("POST", "/api/potential-customers", {
            "customer_code": "INV-LEAD-1", "full_name": "Invoice Lead", "phone": "0911111111",
            "email": "lead@example.test", "parent_name": "Lead Guardian", "parent_phone": "0922222222",
            "parent_email": "lead-guardian@example.test", "branch_id": self.branch_id,
        })
        self.assertEqual(status, 201, response)
        payload = self.payload()
        payload.update({"customer_type": "LEAD", "customer_id": response["data"]["id"],
                        "invoice_code": "INV-LEAD-BILL", "customer_name": "Spoofed Name",
                        "total_amount": 1, "payment_amount": 1, "payment_method": "wallet"})
        status, response = self.admin.request("POST", "/api/finance/bills", payload)
        self.assertEqual(status, 201, response)
        bill = response["data"]
        self.assertEqual((bill["customer_name"], bill["total_amount"], bill["payment_amount"], bill["payment_method"]),
                         ("Invoice Lead", 950000, 500000, "MIXED"))
        self.assertEqual(bill["customer_contact"], {
            "phone": "0911111111", "email": "lead@example.test",
            "parents": [{"name": "Lead Guardian", "phone": "0922222222", "email": "lead-guardian@example.test"}],
        })

    def test_legacy_bill_remains_readable(self) -> None:
        status, response = self.admin.request("POST", "/api/finance/bills", {
            "invoice_code": "INV-LEGACY-1", "payment_amount": 123000,
        })
        self.assertEqual(status, 201, response)
        detail = self.admin.request("GET", f"/api/finance/bills/{response['data']['id']}")
        self.assertEqual(detail[0], 200, detail)
        self.assertEqual(detail[1]["data"]["payment_amount"], 123000)
        self.assertEqual(detail[1]["data"]["lines"], [])
        self.assertEqual(detail[1]["data"]["customer_contact"], {"phone": "", "email": "", "parents": []})

    def test_older_database_migrates_without_losing_bill(self) -> None:
        path = Path(self.tmp.name) / "older.sqlite3"
        old = sqlite3.connect(path)
        old.execute("CREATE TABLE finance_bills (id INTEGER PRIMARY KEY, invoice_code TEXT NOT NULL UNIQUE, "
                    "contract_code TEXT NOT NULL DEFAULT '', class_code TEXT NOT NULL DEFAULT '', "
                    "subject TEXT NOT NULL DEFAULT '', customer_name TEXT NOT NULL DEFAULT '', payment_amount REAL, "
                    "sales_owner TEXT NOT NULL DEFAULT '', created_by INTEGER, center TEXT NOT NULL DEFAULT '', "
                    "branch TEXT NOT NULL DEFAULT '', employee TEXT NOT NULL DEFAULT '', "
                    "confirmation_status TEXT NOT NULL DEFAULT 'PENDING', payment_method TEXT NOT NULL DEFAULT '', "
                    "note TEXT NOT NULL DEFAULT '', invoice_date TEXT, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, "
                    "updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, version INTEGER NOT NULL DEFAULT 1)")
        old.execute("INSERT INTO finance_bills(invoice_code,payment_amount) VALUES('OLD-INV-1',123000)")
        old.execute("CREATE TABLE finance_bill_lines (id INTEGER PRIMARY KEY AUTOINCREMENT, bill_id INTEGER NOT NULL, "
                    "catalog_item_id INTEGER, description TEXT NOT NULL, quantity INTEGER NOT NULL, unit_price INTEGER NOT NULL, "
                    "discount INTEGER NOT NULL DEFAULT 0, amount INTEGER NOT NULL, position INTEGER NOT NULL)")
        old.execute("INSERT INTO finance_bill_lines(bill_id,description,quantity,unit_price,amount,position) "
                    "VALUES(1,'Old invoice line',1,123000,123000,0)")
        old.commit()
        old.close()
        migrated = connect(path)
        try:
            row = migrated.execute("SELECT invoice_code,payment_amount,customer_type,customer_id,total_amount FROM finance_bills").fetchone()
            self.assertEqual((row["invoice_code"], row["payment_amount"], row["customer_type"]), ("OLD-INV-1", 123000, None))
            line = migrated.execute("SELECT description,course_id,inventory_item_id,class_id FROM finance_bill_lines").fetchone()
            self.assertEqual(tuple(line), ("Old invoice line", None, None, None))
        finally:
            migrated.close()


if __name__ == "__main__":
    unittest.main()
