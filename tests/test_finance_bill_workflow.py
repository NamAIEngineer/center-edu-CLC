"""Invoice line, payment, and due-date persistence on a disposable production DB."""
from __future__ import annotations

import os
import sqlite3
import tempfile
import threading
import unittest
from pathlib import Path
from unittest.mock import patch

from app import connect, create_server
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
            "email": "invoice-student@example.test", "branch_id": self.branch_id,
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

    def test_invalid_financial_totals_do_not_create_or_overwrite(self) -> None:
        invalid = self.payload()
        invalid["payments"] = [{"method": "cash", "amount": 1000000}]
        status, response = self.admin.request("POST", "/api/finance/bills", invalid)
        self.assertEqual(status, 400, response)
        self.assertEqual(self.server.service.db.execute("SELECT COUNT(*) FROM finance_bills").fetchone()[0], 0)
        invalid = self.payload()
        invalid["due_dates"][0]["amount"] = 500000
        self.assertEqual(self.admin.request("POST", "/api/finance/bills", invalid)[0], 400)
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
            "customer_code": "INV-LEAD-1", "full_name": "Invoice Lead", "branch_id": self.branch_id,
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

    def test_legacy_bill_remains_readable(self) -> None:
        status, response = self.admin.request("POST", "/api/finance/bills", {
            "invoice_code": "INV-LEGACY-1", "payment_amount": 123000,
        })
        self.assertEqual(status, 201, response)
        detail = self.admin.request("GET", f"/api/finance/bills/{response['data']['id']}")
        self.assertEqual(detail[0], 200, detail)
        self.assertEqual(detail[1]["data"]["payment_amount"], 123000)
        self.assertEqual(detail[1]["data"]["lines"], [])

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
        old.commit()
        old.close()
        migrated = connect(path)
        try:
            row = migrated.execute("SELECT invoice_code,payment_amount,customer_type,customer_id,total_amount FROM finance_bills").fetchone()
            self.assertEqual((row["invoice_code"], row["payment_amount"], row["customer_type"]), ("OLD-INV-1", 123000, None))
            self.assertEqual(migrated.execute("SELECT COUNT(*) FROM finance_bill_lines").fetchone()[0], 0)
        finally:
            migrated.close()


if __name__ == "__main__":
    unittest.main()
