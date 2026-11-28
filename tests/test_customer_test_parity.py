"""Test appointment confirmation is separate from test score and can be removed."""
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


class CustomerTestParityTests(unittest.TestCase):
    def setUp(self) -> None:
        self.tmp = tempfile.TemporaryDirectory(prefix="center-edu-customer-test-")
        self.env = patch.dict(os.environ, {"CENTER_EDU_ADMIN_PASSWORD": "test-customer-test-parity"})
        self.env.start()
        self.server = create_server(Path(self.tmp.name) / "production.sqlite3", "127.0.0.1", 0, production=True)
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        self.thread.start()
        self.client = ApiClient(self.server)
        self.assertEqual(self.client.request("POST", "/api/auth/login", {
            "login": "admin", "password": "test-customer-test-parity",
        })[0], 200)

    def tearDown(self) -> None:
        self.server.shutdown()
        self.server.server_close()
        self.server.service.close()
        self.env.stop()
        self.tmp.cleanup()

    def test_confirmation_and_delete_survive_reload(self) -> None:
        created_status, created = self.client.request("POST", "/api/customer-tests", {
            "customer_name": "Khách hàng thử", "test_date": "2026-11-29",
        })
        self.assertEqual(created_status, 201, created)
        test_id = created["data"]["id"]
        self.assertEqual(created["data"]["confirmation_status"], "")
        self.assertEqual(created["data"]["status"], "BOOKED")

        invalid_status, _ = self.client.request("POST", f"/api/customer-tests/{test_id}", {
            "confirmation_status": "UNKNOWN",
        })
        self.assertEqual(invalid_status, 400)
        updated_status, updated = self.client.request("POST", f"/api/customer-tests/{test_id}", {
            "confirmation_status": "CONFIRMED",
        })
        self.assertEqual(updated_status, 200, updated)
        self.assertEqual(updated["data"]["confirmation_status"], "CONFIRMED")
        self.assertEqual(updated["data"]["status"], "BOOKED")
        listed_status, listed = self.client.request("GET", "/api/customer-tests")
        self.assertEqual(listed_status, 200)
        self.assertEqual(listed["data"][0]["confirmation_status"], "CONFIRMED")

        deleted_status, deleted = self.client.request("DELETE", f"/api/customer-tests/{test_id}")
        self.assertEqual(deleted_status, 200, deleted)
        self.assertTrue(deleted["data"]["deleted"])
        self.assertEqual(self.client.request("GET", "/api/customer-tests")[1]["data"], [])
        self.assertEqual(self.client.request("GET", f"/api/customer-tests/{test_id}")[0], 404)

    def test_old_database_gains_confirmation_column_without_losing_row(self) -> None:
        old_db = Path(self.tmp.name) / "old.sqlite3"
        with sqlite3.connect(old_db) as db:
            db.executescript("""
                CREATE TABLE customer_tests (
                    id INTEGER PRIMARY KEY, customer_name TEXT NOT NULL,
                    parent_name TEXT NOT NULL DEFAULT '', test_date TEXT NOT NULL,
                    score REAL, sales_owner TEXT NOT NULL DEFAULT '',
                    note TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'BOOKED',
                    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
                    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
                );
                INSERT INTO customer_tests(id,customer_name,test_date) VALUES(7,'Bản ghi cũ','2026-11-29');
            """)
        migrated = connect(old_db)
        try:
            row = migrated.execute("SELECT id,customer_name,confirmation_status FROM customer_tests WHERE id=7").fetchone()
            self.assertEqual((row["id"], row["customer_name"], row["confirmation_status"]), (7, "Bản ghi cũ", ""))
        finally:
            migrated.close()


if __name__ == "__main__":
    unittest.main()
