"""Local product contract for the reference Cơ sở vật chất screen."""
from __future__ import annotations

import tempfile
import threading
import unittest
from pathlib import Path
from urllib.parse import urlencode

from app import create_server
from test_app import ApiClient, TEST_PASSWORD


class FacilityGeneratedScreenTests(unittest.TestCase):
    route = "/setup/facility"

    def setUp(self) -> None:
        self.tmp = tempfile.TemporaryDirectory(prefix="center-edu-facility-screen-")
        self.server = create_server(Path(self.tmp.name) / "center.sqlite3", "127.0.0.1", 0)
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        self.thread.start()
        self.admin = ApiClient(self.server)
        status, login = self.admin.request("POST", "/api/auth/login", {
            "login": "admin", "password": TEST_PASSWORD,
        })
        self.assertEqual(status, 200, login)

    def tearDown(self) -> None:
        self.server.shutdown()
        self.server.server_close()
        self.server.service.close()
        self.tmp.cleanup()

    def test_facility_starts_empty_and_crud_persists_in_display_order(self) -> None:
        listed = self.admin.request("GET", "/api/generated/screens?route=%2Fsetup%2Ffacility")
        self.assertEqual(listed[0], 200, listed[1])
        self.assertEqual(listed[1]["data"]["records"], [])
        self.assertEqual(listed[1]["data"]["spec"]["buttons"], ["Thêm phòng", "Xuất Excel"])

        missing_name = self.admin.request("POST", "/api/generated/screens", {
            "route": self.route, "data": {"display_order": 0, "note": "QA"},
        })
        self.assertEqual(missing_name[0], 400, missing_name[1])
        invalid_order = self.admin.request("POST", "/api/generated/screens", {
            "route": self.route, "data": {"name": "Invalid QA room", "display_order": -1},
        })
        self.assertEqual(invalid_order[0], 400, invalid_order[1])

        status, first = self.admin.request("POST", "/api/generated/screens", {
            "route": self.route,
            "data": {"name": "QA facility room first", "display_order": 8, "note": "Initial note"},
        })
        self.assertEqual(status, 201, first)
        first = first["data"]
        self.assertEqual(first["data"]["display_order"], 8)

        status, second = self.admin.request("POST", "/api/generated/screens", {
            "route": self.route,
            "data": {"name": "QA facility room second", "display_order": 1},
        })
        self.assertEqual(status, 201, second)
        second = second["data"]

        status, defaulted = self.admin.request("POST", "/api/generated/screens", {
            "route": self.route, "data": {"name": "QA facility room default"},
        })
        self.assertEqual(status, 201, defaulted)
        defaulted = defaulted["data"]
        self.assertEqual(defaulted["data"]["display_order"], 0)

        current = self.admin.request("GET", "/api/generated/screens?route=%2Fsetup%2Ffacility")[1]["data"]["records"]
        self.assertEqual([row["data"]["name"] for row in current], [
            "QA facility room default", "QA facility room second", "QA facility room first",
        ])
        self.assertEqual([row["data"]["display_order"] for row in current], [0, 1, 8])

        status, updated = self.admin.request("POST", f"/api/generated/screens/{first['id']}", {
            "route": self.route,
            "data": {"name": "QA facility room edited", "display_order": 0, "note": "Saved note"},
            "version": first["version"], "updated_at": first["updated_at"], "full_body": True,
        })
        self.assertEqual(status, 200, updated)
        updated = updated["data"]
        self.assertEqual(updated["data"]["note"], "Saved note")
        self.assertEqual(updated["data"]["display_order"], 0)

        reloaded = self.admin.request("GET", "/api/generated/screens?route=%2Fsetup%2Ffacility")[1]["data"]["records"]
        self.assertEqual(reloaded[0]["data"]["name"], "QA facility room edited")
        delete_query = urlencode({
            "route": self.route,
            "version": second["version"],
            "updated_at": second["updated_at"],
        })
        status, deleted = self.admin.request("DELETE", f"/api/generated/screens/{second['id']}?{delete_query}")
        self.assertEqual(status, 200, deleted)
        self.assertTrue(deleted["data"]["deleted"])
        after_delete = self.admin.request("GET", "/api/generated/screens?route=%2Fsetup%2Ffacility")[1]["data"]["records"]
        self.assertEqual({row["id"] for row in after_delete}, {first["id"], defaulted["id"]})


if __name__ == "__main__":
    unittest.main()
