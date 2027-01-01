from __future__ import annotations

import tempfile
import threading
import unittest
from urllib.parse import urlencode
from pathlib import Path

from app import create_server
from test_app import ApiClient, TEST_PASSWORD


class FinanceItemExportTests(unittest.TestCase):
    def setUp(self) -> None:
        self.tmp = tempfile.TemporaryDirectory()
        self.server = create_server(Path(self.tmp.name) / "export.sqlite3", "127.0.0.1", 0)
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        self.thread.start()
        self.admin = ApiClient(self.server)
        status, payload = self.admin.request("POST", "/api/auth/login", {
            "login": "admin", "password": TEST_PASSWORD,
        })
        self.assertEqual(status, 200, payload)
        status, payload = self.admin.request("POST", "/api/finance/items", {
            "code": "EXPORT-ITEM", "fullname": "Vật phẩm QA xuất kho", "quantity": 10, "sale_price": 20000,
        })
        self.assertEqual(status, 201, payload)
        self.item_id = payload["data"]["id"]

    def tearDown(self) -> None:
        self.server.shutdown()
        self.server.server_close()
        self.server.service.close()
        self.tmp.cleanup()

    def test_create_export_voucher_atomically_decreases_item_quantity(self) -> None:
        status, payload = self.admin.request("POST", "/api/finance/item-exports", {
            "export_date": "2026-11-30T10:00:00", "reason": "Bán ra ngoài", "item_id": self.item_id,
            "quantity": 4, "unit_price": 18000, "discount": 2000, "customer_name": "Khách QA",
            "branch": "Trung tâm Demo",
        })
        self.assertEqual(status, 201, payload)
        self.assertEqual(payload["data"]["item_id"], self.item_id)
        self.assertEqual(payload["data"]["quantity"], 4)
        self.assertEqual(payload["data"]["total_amount"], 4 * 18000 - 2000)
        self.assertTrue(payload["data"]["export_code"].startswith("PXK-"))

        status, item = self.admin.request("GET", f"/api/finance/items/{self.item_id}")
        self.assertEqual(status, 200, item)
        self.assertEqual(item["data"]["quantity"], 6)

        status, listing = self.admin.request("GET", f"/api/finance/item-exports?item_id={self.item_id}")
        self.assertEqual(status, 200, listing)
        self.assertEqual(len(listing["data"]), 1)
        self.assertEqual(listing["data"][0]["quantity"], 4)
        filtered_query = urlencode({
            "q": "Khách QA", "customer_name": "Khách QA", "status": "Đã xuất kho",
            "reason": "Bán ra ngoài", "date_from": "2026-11-30", "date_to": "2026-11-30", "date": "2026-11-30",
        })
        status, filtered = self.admin.request("GET", f"/api/finance/item-exports?{filtered_query}")
        self.assertEqual(status, 200, filtered)
        self.assertEqual([row["export_code"] for row in filtered["data"]], [payload["data"]["export_code"]])
        status, no_match = self.admin.request("GET", f"/api/finance/item-exports?{urlencode({'date_from': '2026-12-01'})}")
        self.assertEqual(status, 200, no_match)
        self.assertEqual(no_match["data"], [])

    def test_rejects_quantity_exceeding_stock_and_leaves_quantity_unchanged(self) -> None:
        status, payload = self.admin.request("POST", "/api/finance/item-exports", {
            "export_date": "2026-11-30T10:00:00", "item_id": self.item_id, "quantity": 999,
        })
        self.assertEqual(status, 400, payload)
        self.assertEqual(payload["error"]["code"], "VALIDATION_ERROR")

        status, payload = self.admin.request("POST", "/api/finance/item-exports", {
            "export_date": "2026-11-30T10:00:00", "item_id": 999999, "quantity": 1,
        })
        self.assertEqual(status, 404, payload)
        self.assertEqual(payload["error"]["code"], "FINANCE_ITEM_NOT_FOUND")

        status, item = self.admin.request("GET", f"/api/finance/items/{self.item_id}")
        self.assertEqual(status, 200, item)
        self.assertEqual(item["data"]["quantity"], 10)

    def test_sale_only_staff_cannot_create_export_voucher(self) -> None:
        status, payload = self.admin.request("POST", "/api/staff", {
            "fullname": "Sale Export QA", "username": "sale_export_qa",
            "email": "sale-export-qa@example.test", "password": "SaleExportQA123",
            "roles": ["Nhân viên sale"],
        })
        self.assertEqual(status, 201, payload)
        sale = ApiClient(self.server)
        status, payload = sale.request("POST", "/api/auth/login", {
            "login": "sale_export_qa", "password": "SaleExportQA123",
        })
        self.assertEqual(status, 200, payload)
        status, payload = sale.request("POST", "/api/finance/item-exports", {
            "export_date": "2026-11-30T10:00:00", "item_id": self.item_id, "quantity": 2,
        })
        self.assertEqual(status, 403, payload)
        self.assertEqual(payload["error"]["code"], "FORBIDDEN")

        status, item = self.admin.request("GET", f"/api/finance/items/{self.item_id}")
        self.assertEqual(status, 200, item)
        self.assertEqual(item["data"]["quantity"], 10)

    def _seed_report_exports(self) -> None:
        samples = [
            ("2026-11-30T09:00:00", "QA Branch A", "A đầu ngày"),
            ("2026-11-30T23:30:00", "QA Branch A", "A cuối ngày"),
            ("2026-11-30T23:30:00", "QA Branch B", "B cuối ngày"),
            ("2026-12-01T00:01:00", "QA Branch A", "A ngày sau"),
        ]
        for export_date, branch, customer_name in samples:
            status, payload = self.admin.request("POST", "/api/finance/item-exports", {
                "export_date": export_date, "reason": "QA report filter", "item_id": self.item_id,
                "quantity": 1, "unit_price": 20000, "customer_name": customer_name, "branch": branch,
            })
            self.assertEqual(status, 201, payload)

    def _report_export_rows(self, **filters: str) -> list[dict]:
        query = urlencode({"route": "/report/finance/revenue_item/export", **filters})
        status, payload = self.admin.request("GET", f"/api/reports/run?{query}")
        self.assertEqual(status, 200, payload)
        return payload["data"]["rows"]

    def test_export_report_filters_by_center(self) -> None:
        self._seed_report_exports()
        rows = self._report_export_rows(filter_1="QA Branch A")
        self.assertEqual({row["khach_hang"] for row in rows}, {"A đầu ngày", "A cuối ngày", "A ngày sau"})

    def test_export_report_end_date_includes_late_same_day_rows(self) -> None:
        self._seed_report_exports()
        rows = self._report_export_rows(from_date="2026-11-30", to_date="2026-11-30")
        self.assertEqual({row["khach_hang"] for row in rows}, {"A đầu ngày", "A cuối ngày", "B cuối ngày"})

    def test_export_report_accepts_vietnamese_date_filter_format(self) -> None:
        self._seed_report_exports()
        expected = {"A đầu ngày", "A cuối ngày", "B cuối ngày"}
        for date_value in ("30/11/2026", "30-11-2026"):
            with self.subTest(date_value=date_value):
                rows = self._report_export_rows(from_date=date_value, to_date=date_value)
                self.assertEqual({row["khach_hang"] for row in rows}, expected)

    def test_export_report_projects_item_code_from_catalogue(self) -> None:
        self._seed_report_exports()
        rows = self._report_export_rows(filter_1="QA Branch A")
        self.assertTrue(rows)
        self.assertTrue(all(row["ma_vat_pham"] == "EXPORT-ITEM" for row in rows))


if __name__ == "__main__":
    unittest.main()
