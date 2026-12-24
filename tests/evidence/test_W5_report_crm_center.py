import json
import os
import sqlite3
import tempfile
import unittest
from pathlib import Path

from app import CenterEduService
from modules.report_crm_center import _attach_invoice_receipts


class W5CrmCenterReportTest(unittest.TestCase):
    def setUp(self):
        self._old = os.environ.get("CENTER_EDU_RICH_DEMO")
        os.environ["CENTER_EDU_RICH_DEMO"] = "1"
        self.tmp = tempfile.TemporaryDirectory()
        self.service = CenterEduService(Path(self.tmp.name) / "w5.sqlite3")

    def tearDown(self):
        self.service.close()
        self.tmp.cleanup()
        if self._old is None:
            os.environ.pop("CENTER_EDU_RICH_DEMO", None)
        else:
            os.environ["CENTER_EDU_RICH_DEMO"] = self._old

    def test_center_and_crm_routes_use_domain_rows(self):
        for route in (
            "/report/center/staff_teacher",
            "/report/center/student_statistical/index",
            "/report/crm/customer_care/index",
            "/report/crm/customer_report/index",
            "/report/crm/customer_statistic/index",
            "/report/crm/customer_trailer",
            "/report/crm/customer_care_result_by_source",
        ):
            report = self.service.report_engine_v2.run(route, limit=10)
            self.assertIn(report["data_status"], {"OBSERVED", "PARTIAL"}, route)
            self.assertTrue(report["rows"], route)
            self.assertNotIn("UNKNOWN", json.dumps(report, ensure_ascii=False), route)

    def test_rich_demo_class_posts_are_event_backed(self):
        report = self.service.report_engine_v2.run("/report/center/class_post/index")
        self.assertEqual(report["data_status"], "OBSERVED")
        self.assertEqual(len(report["rows"]), 25)
        self.assertNotIn("UNKNOWN", json.dumps(report, ensure_ascii=False))

    def test_empty_database_class_posts_are_explicit_no_data(self):
        old = os.environ.pop("CENTER_EDU_RICH_DEMO", None)
        empty_tmp = tempfile.TemporaryDirectory()
        try:
            empty_service = CenterEduService(Path(empty_tmp.name) / "empty.sqlite3")
            report = empty_service.report_engine_v2.run("/report/center/class_post/index")
            self.assertEqual(report["rows"], [])
            self.assertEqual(report["data_status"], "NO_DATA")
            empty_service.close()
        finally:
            empty_tmp.cleanup()
            if old is not None:
                os.environ["CENTER_EDU_RICH_DEMO"] = old

    def test_customer_status_is_vietnamese_in_projection(self):
        report = self.service.report_engine_v2.run("/report/crm/customer_report/index", limit=3)
        payload = json.dumps(report, ensure_ascii=False)
        self.assertNotIn('"status": "CONVERTED"', payload)
        self.assertNotIn('"status": "LOST"', payload)

    def test_access_history_is_event_backed(self):
        report = self.service.report_engine_v2.run("/report/center/access_history")
        self.assertEqual(report["data_status"], "NO_DATA")
        self.assertEqual(report["rows"], [])

    def test_crm_actual_receipts_include_only_confirmed_invoices(self):
        db = sqlite3.connect(":memory:")
        db.row_factory = sqlite3.Row
        try:
            db.executescript("""
                CREATE TABLE finance_bills (
                    id INTEGER PRIMARY KEY, contract_code TEXT, invoice_code TEXT,
                    payment_amount REAL, confirmation_status TEXT,
                    payment_method TEXT, invoice_date TEXT
                );
                CREATE TABLE finance_contracts (contract_code TEXT, total_amount REAL);
                INSERT INTO finance_contracts VALUES ('QA-RECEIPTS-001', 1000);
                INSERT INTO finance_bills VALUES
                    (1, 'QA-RECEIPTS-001', 'INV-PENDING', 300, 'PENDING', 'cash', '2026-12-10'),
                    (2, 'QA-RECEIPTS-001', 'INV-APPROVED', 400, 'CONFIRMED', 'bank_transfer', '2026-12-11'),
                    (3, 'QA-RECEIPTS-001', 'INV-REJECTED', 200, 'REJECTED', 'card', '2026-12-12');
            """)
            rows = _attach_invoice_receipts([{
                "ma_hop_ong": "QA-RECEIPTS-001", "a_ong": 0, "so_hoa_on": "",
                "hinh_thuc_thanh_toan": "", "thoi_gian_ong": "",
                "so_tien_phai_thu_theo_hop_ong": 0,
            }], db)
            self.assertEqual(rows[0]["a_ong"], 400)
            self.assertEqual(rows[0]["so_hoa_on"], "INV-APPROVED")
            self.assertEqual(rows[0]["hinh_thuc_thanh_toan"], "bank_transfer")
            self.assertEqual(rows[0]["thoi_gian_ong"], "2026-12-11")
            self.assertEqual(rows[0]["so_tien_phai_thu_theo_hop_ong"], 1000)
        finally:
            db.close()

    def test_crm_report_does_not_infer_receipts_without_confirmation_status(self):
        db = sqlite3.connect(":memory:")
        db.row_factory = sqlite3.Row
        try:
            db.executescript("""
                CREATE TABLE finance_bills (
                    id INTEGER PRIMARY KEY, contract_code TEXT, invoice_code TEXT,
                    payment_amount REAL, payment_method TEXT, invoice_date TEXT
                );
                CREATE TABLE finance_contracts (contract_code TEXT, total_amount REAL);
                INSERT INTO finance_contracts VALUES ('QA-LEGACY-001', 900);
                INSERT INTO finance_bills VALUES (1, 'QA-LEGACY-001', 'INV-LEGACY', 500, 'cash', '2026-12-10');
            """)
            rows = _attach_invoice_receipts([{
                "ma_hop_ong": "QA-LEGACY-001", "a_ong": 0, "so_hoa_on": "",
                "hinh_thuc_thanh_toan": "", "thoi_gian_ong": "",
                "so_tien_phai_thu_theo_hop_ong": 0,
            }], db)
            self.assertEqual(rows[0]["a_ong"], 0)
            self.assertEqual(rows[0]["so_hoa_on"], "")
            self.assertEqual(rows[0]["so_tien_phai_thu_theo_hop_ong"], 900)
        finally:
            db.close()

    def test_autoload_registers_crm_center_adapter(self):
        self.assertEqual(self.service.module_registry["report_crm_center"]["status"], "ADAPTER_READY")
        self.assertEqual(self.service.module_registry["finance_report_adapter"]["status"], "ADAPTER_READY")


if __name__ == "__main__":
    unittest.main()
