"""Tenant-owned center branding API and additive database migration."""
from __future__ import annotations

import os
import sqlite3
import tempfile
import threading
import unittest
from pathlib import Path
from unittest.mock import patch

from app import create_server
from modules.branch_manager import Actor, BranchManagerStore, ScopeDenied
from test_app import ApiClient


PNG_1PX = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9Z/h8AAAAASUVORK5CYII="


class TenantBrandStoreTests(unittest.TestCase):
    def test_old_tenant_table_migrates_without_changing_existing_identity(self) -> None:
        db = sqlite3.connect(":memory:")
        db.execute("CREATE TABLE bm_tenants(id INTEGER PRIMARY KEY,name TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'active')")
        db.execute("INSERT INTO bm_tenants(id,name,status) VALUES(7,'Existing Center','active')")
        store = BranchManagerStore(db)
        self.assertEqual(store.public_brand(7)["name"], "Existing Center")
        self.assertEqual(store.public_brand(7)["address"], "")
        updated = store.update_brand(Actor(9, 7, "ADMIN"), {
            "name": "EasyUp English", "address": "175 Ngoc Chi", "hotline": "0867678896",
            "website": "www.easyupenglish.edu.vn", "logo_data": PNG_1PX,
        })
        self.assertEqual(updated["website"], "https://www.easyupenglish.edu.vn")
        self.assertEqual(updated["logo_data"], PNG_1PX)
        self.assertEqual(store.public_brand(7)["name"], "EasyUp English")
        db.close()

    def test_brand_write_is_admin_only_and_rejects_bad_logo(self) -> None:
        db = sqlite3.connect(":memory:")
        store = BranchManagerStore(db)
        store.ensure_tenant("Center EDU")
        with self.assertRaises(ScopeDenied):
            store.update_brand(Actor(2, 1, "STAFF"), {
                "name": "EasyUp English", "address": "175 Ngoc Chi", "hotline": "0867678896",
                "website": "https://www.easyupenglish.edu.vn",
            })
        with self.assertRaises(ValueError):
            store.update_brand(Actor(1, 1, "ADMIN"), {
                "name": "EasyUp English", "address": "175 Ngoc Chi", "hotline": "0867678896",
                "website": "https://www.easyupenglish.edu.vn", "logo_data": "data:image/svg+xml;base64,PHN2Zz4=",
            })
        db.close()


class TenantBrandApiTests(unittest.TestCase):
    def setUp(self) -> None:
        self.tmp = tempfile.TemporaryDirectory(prefix="center-brand-")
        self.env = patch.dict(os.environ, {"CENTER_EDU_ADMIN_PASSWORD": "brand-test-password"})
        self.env.start()
        self.db_path = Path(self.tmp.name) / "center.sqlite3"
        self.server = create_server(self.db_path, "127.0.0.1", 0, production=True)
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        self.thread.start()
        self.admin = ApiClient(self.server)
        self.assertEqual(self.admin.request("POST", "/api/auth/login", {
            "login": "admin", "password": "brand-test-password",
        })[0], 200)

    def tearDown(self) -> None:
        self.server.shutdown()
        self.server.server_close()
        self.server.service.close()
        self.env.stop()
        self.tmp.cleanup()

    def test_public_brand_reads_after_admin_save_and_survives_reopen(self) -> None:
        public = ApiClient(self.server)
        self.assertEqual(public.request("GET", "/api/brand")[1]["data"]["name"], "Center EDU")
        status, result = self.admin.request("POST", "/api/brand", {
            "name": "Hệ thống anh ngữ Quốc tế EasyUp English",
            "address": "175 Ngọc chi, Vĩnh Thanh, Hà Nội",
            "hotline": "0867678896", "website": "www.easyupenglish.edu.vn", "logo_data": PNG_1PX,
        })
        self.assertEqual(status, 200, result)
        self.assertEqual(result["data"]["website"], "https://www.easyupenglish.edu.vn")
        self.assertEqual(public.request("GET", "/api/brand")[1]["data"], result["data"])

        self.server.shutdown()
        self.server.server_close()
        self.server.service.close()
        self.server = create_server(self.db_path, "127.0.0.1", 0, production=True)
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        self.thread.start()
        self.assertEqual(ApiClient(self.server).request("GET", "/api/brand")[1]["data"], result["data"])

    def test_invalid_logo_is_rejected_without_overwriting_existing_brand(self) -> None:
        original = self.admin.request("GET", "/api/brand")[1]["data"]
        status, result = self.admin.request("POST", "/api/brand", {
            "name": "EasyUp", "address": "175 Ngọc chi, Vĩnh Thanh, Hà Nội",
            "hotline": "0867678896", "website": "https://www.easyupenglish.edu.vn",
            "logo_data": "data:image/svg+xml;base64,PHN2Zz4=",
        })
        self.assertEqual(status, 400)
        self.assertEqual(self.admin.request("GET", "/api/brand")[1]["data"], original)

    def test_teacher_cannot_change_tenant_brand(self) -> None:
        branch = self.admin.request("POST", "/api/branch-manager/branches", {
            "code": "BRAND-QA", "name": "Brand QA",
        })[1]["data"]
        status, created = self.admin.request("POST", "/api/teachers", {
            "full_name": "Brand QA Teacher", "username": "brand_qa_teacher",
            "email": "brand-qa-teacher@example.test", "password": "brand-teacher-pass",
            "branch_id": branch["id"],
        })
        self.assertEqual(status, 201, created)
        teacher = ApiClient(self.server)
        self.assertEqual(teacher.request("POST", "/api/auth/login", {
            "login": "brand_qa_teacher", "password": "brand-teacher-pass",
        })[0], 200)
        status, result = teacher.request("POST", "/api/brand", {
            "name": "Wrong center", "address": "175 Ngọc chi", "hotline": "0867678896",
            "website": "https://www.easyupenglish.edu.vn",
        })
        self.assertEqual(status, 403, result)


if __name__ == "__main__":
    unittest.main()
