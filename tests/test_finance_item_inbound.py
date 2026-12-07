from __future__ import annotations

import tempfile
import threading
import unittest
from pathlib import Path
from urllib.parse import urlencode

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
        created = payload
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
        filtered_query = urlencode({
            "q": created["data"]["code"], "item_id": self.item_id,
            "creator_id": created["data"]["created_by"], "reason": "Nhập bổ sung",
            "date_from": "2026-11-30", "date_to": "2026-11-30", "date": "2026-11-30",
        })
        status, filtered = self.admin.request("GET", f"/api/finance/item-inbounds?{filtered_query}")
        self.assertEqual(status, 200, filtered)
        self.assertEqual([row["code"] for row in filtered["data"]], [created["data"]["code"]])
        status, no_match = self.admin.request("GET", f"/api/finance/item-inbounds?{urlencode({'reason': 'Không khớp'})}")
        self.assertEqual(status, 200, no_match)
        self.assertEqual(no_match["data"], [])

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

    def test_update_inbound_adjusts_stock_by_quantity_delta(self) -> None:
        status, created = self.admin.request("POST", "/api/finance/item-inbounds", {
            "voucher_date": "2026-11-30", "reason": "Nhập bổ sung", "item_id": self.item_id,
            "quantity": 5, "unit_price": 9000, "branch": "Trung tâm Demo",
        })
        self.assertEqual(status, 201, created)
        inbound_id = created["data"]["id"]

        status, updated = self.admin.request("POST", f"/api/finance/item-inbounds/{inbound_id}", {
            "voucher_date": "2026-12-01", "reason": "Điều chỉnh phiếu", "quantity": 3, "unit_price": 12000,
        })
        self.assertEqual(status, 200, updated)
        self.assertEqual(updated["data"]["quantity"], 3)
        self.assertEqual(updated["data"]["unit_price"], 12000)
        status, item = self.admin.request("GET", f"/api/finance/items/{self.item_id}")
        self.assertEqual(status, 200, item)
        self.assertEqual(item["data"]["quantity"], 8)

    def test_update_and_delete_cannot_reduce_stock_below_zero(self) -> None:
        status, created = self.admin.request("POST", "/api/finance/item-inbounds", {
            "voucher_date": "2026-11-30", "reason": "Nhập bổ sung", "item_id": self.item_id,
            "quantity": 5, "unit_price": 9000,
        })
        self.assertEqual(status, 201, created)
        inbound_id = created["data"]["id"]
        status, exported = self.admin.request("POST", "/api/finance/item-exports", {
            "export_date": "2026-11-30T10:00:00", "item_id": self.item_id,
            "quantity": 9, "unit_price": 10000,
        })
        self.assertEqual(status, 201, exported)

        status, payload = self.admin.request("POST", f"/api/finance/item-inbounds/{inbound_id}", {
            "quantity": 1,
        })
        self.assertEqual(status, 409, payload)
        self.assertEqual(payload["error"]["code"], "FINANCE_ITEM_STOCK_CONFLICT")
        status, payload = self.admin.request("DELETE", f"/api/finance/item-inbounds/{inbound_id}")
        self.assertEqual(status, 409, payload)
        status, item = self.admin.request("GET", f"/api/finance/items/{self.item_id}")
        self.assertEqual(status, 200, item)
        self.assertEqual(item["data"]["quantity"], 1)

    def test_delete_soft_hides_voucher_and_reverses_stock_once(self) -> None:
        status, created = self.admin.request("POST", "/api/finance/item-inbounds", {
            "voucher_date": "2026-11-30", "reason": "Nhập bổ sung", "item_id": self.item_id,
            "quantity": 3, "unit_price": 9000,
        })
        self.assertEqual(status, 201, created)
        inbound_id = created["data"]["id"]
        status, deleted = self.admin.request("DELETE", f"/api/finance/item-inbounds/{inbound_id}")
        self.assertEqual(status, 200, deleted)
        self.assertEqual(deleted["data"]["quantity_reversed"], 3)
        status, listing = self.admin.request("GET", f"/api/finance/item-inbounds?item_id={self.item_id}")
        self.assertEqual(status, 200, listing)
        self.assertEqual(listing["data"], [])
        status, item = self.admin.request("GET", f"/api/finance/items/{self.item_id}")
        self.assertEqual(status, 200, item)
        self.assertEqual(item["data"]["quantity"], 5)
        status, repeated = self.admin.request("DELETE", f"/api/finance/item-inbounds/{inbound_id}")
        self.assertEqual(status, 404, repeated)

    def test_sale_only_staff_cannot_update_or_delete_inbound_voucher(self) -> None:
        status, created = self.admin.request("POST", "/api/finance/item-inbounds", {
            "voucher_date": "2026-11-30", "reason": "Nhập bổ sung", "item_id": self.item_id,
            "quantity": 2, "unit_price": 9000,
        })
        self.assertEqual(status, 201, created)
        inbound_id = created["data"]["id"]
        status, staff = self.admin.request("POST", "/api/staff", {
            "fullname": "Sale Inbound Update QA", "username": "sale_inbound_update_qa",
            "email": "sale-inbound-update-qa@example.test", "password": "SaleInboundUpdateQA123",
            "roles": ["Nhân viên sale"],
        })
        self.assertEqual(status, 201, staff)
        sale = ApiClient(self.server)
        status, login = sale.request("POST", "/api/auth/login", {"login": "sale_inbound_update_qa", "password": "SaleInboundUpdateQA123"})
        self.assertEqual(status, 200, login)
        status, payload = sale.request("POST", f"/api/finance/item-inbounds/{inbound_id}", {"quantity": 3})
        self.assertEqual(status, 403, payload)
        status, payload = sale.request("DELETE", f"/api/finance/item-inbounds/{inbound_id}")
        self.assertEqual(status, 403, payload)
        status, item = self.admin.request("GET", f"/api/finance/items/{self.item_id}")
        self.assertEqual(status, 200, item)
        self.assertEqual(item["data"]["quantity"], 7)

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
