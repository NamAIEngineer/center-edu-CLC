from __future__ import annotations

import tempfile
import threading
import unittest
from pathlib import Path

from app import create_server
from test_app import ApiClient, TEST_PASSWORD


class FinanceItemInboundTests(unittest.TestCase):
    def setUp(self) -> None:
        self.tmp = tempfile.TemporaryDirectory()
        self.server = create_server(Path(self.tmp.name) / "inbound.sqlite3", "127.0.0.1", 0)
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        self.thread.start()
        self.admin = ApiClient(self.server)
        status, payload = self.admin.request("POST", "/api/auth/login", {
            "login": "admin", "password": TEST_PASSWORD,
        })
        self.assertEqual(status, 200, payload)
        status, payload = self.admin.request("POST", "/api/finance/items", {
            "code": "INBOUND-ITEM", "fullname": "Vật phẩm QA nhập kho", "quantity": 5, "sale_price": 10000,
        })
        self.assertEqual(status, 201, payload)
        self.item_id = payload["data"]["id"]

    def tearDown(self) -> None:
        self.server.shutdown()
        self.server.server_close()
        self.server.service.close()
        self.tmp.cleanup()

    def test_create_inbound_voucher_atomically_increases_item_quantity(self) -> None:
        status, payload = self.admin.request("POST", "/api/finance/item-inbounds", {
            "voucher_date": "2026-11-30", "reason": "Nhập bổ sung", "item_id": self.item_id,
            "quantity": 7, "unit_price": 9000, "branch": "Trung tâm Demo",
        })
        self.assertEqual(status, 201, payload)
        self.assertEqual(payload["data"]["item_id"], self.item_id)
        self.assertEqual(payload["data"]["quantity"], 7)
        self.assertTrue(payload["data"]["code"].startswith("PNK-"))

        status, item = self.admin.request("GET", f"/api/finance/items/{self.item_id}")
        self.assertEqual(status, 200, item)
        self.assertEqual(item["data"]["quantity"], 12)

        status, listing = self.admin.request("GET", f"/api/finance/item-inbounds?item_id={self.item_id}")
        self.assertEqual(status, 200, listing)
        self.assertEqual(len(listing["data"]), 1)
        self.assertEqual(listing["data"][0]["quantity"], 7)
        status, me = self.admin.request("GET", "/api/auth/me")
        self.assertEqual(status, 200, me)
        self.assertEqual(listing["data"][0]["created_by_name"], me["user"]["full_name"])

    def test_rejects_zero_or_negative_quantity_and_unknown_item(self) -> None:
        status, payload = self.admin.request("POST", "/api/finance/item-inbounds", {
            "voucher_date": "2026-11-30", "item_id": self.item_id, "quantity": 0,
        })
        self.assertEqual(status, 400, payload)
        self.assertEqual(payload["error"]["code"], "VALIDATION_ERROR")

        status, payload = self.admin.request("POST", "/api/finance/item-inbounds", {
            "voucher_date": "2026-11-30", "item_id": 999999, "quantity": 1,
        })
        self.assertEqual(status, 404, payload)
        self.assertEqual(payload["error"]["code"], "FINANCE_ITEM_NOT_FOUND")

        status, item = self.admin.request("GET", f"/api/finance/items/{self.item_id}")
        self.assertEqual(status, 200, item)
        self.assertEqual(item["data"]["quantity"], 5)

    def test_sale_only_staff_cannot_create_inbound_voucher(self) -> None:
        status, payload = self.admin.request("POST", "/api/staff", {
            "fullname": "Sale Inbound QA", "username": "sale_inbound_qa",
            "email": "sale-inbound-qa@example.test", "password": "SaleInboundQA123",
            "roles": ["Nhân viên sale"],
        })
        self.assertEqual(status, 201, payload)
        sale = ApiClient(self.server)
        status, payload = sale.request("POST", "/api/auth/login", {
            "login": "sale_inbound_qa", "password": "SaleInboundQA123",
        })
        self.assertEqual(status, 200, payload)
        status, payload = sale.request("POST", "/api/finance/item-inbounds", {
            "voucher_date": "2026-11-30", "item_id": self.item_id, "quantity": 3,
        })
        self.assertEqual(status, 403, payload)
        self.assertEqual(payload["error"]["code"], "FORBIDDEN")

        status, item = self.admin.request("GET", f"/api/finance/items/{self.item_id}")
        self.assertEqual(status, 200, item)
        self.assertEqual(item["data"]["quantity"], 5)


if __name__ == "__main__":
    unittest.main()
