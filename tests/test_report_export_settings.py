"""Tenant Excel switches must persist and control the actual download API."""
import json
import os
import tempfile
import threading
import unittest
from pathlib import Path
from urllib.parse import urlencode
from unittest.mock import patch

from app import create_server
from test_app import ApiClient


class ReportExportSettingsTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory(prefix="center-edu-export-settings-")
        self.env = patch.dict(os.environ, {"CENTER_EDU_ADMIN_PASSWORD": "test-export-settings"})
        self.env.start()
        self.server = create_server(Path(self.tmp.name) / "center.sqlite3", "127.0.0.1", 0, production=True)
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        self.thread.start()
        self.admin = ApiClient(self.server)
        self.assertEqual(self.admin.request("POST", "/api/auth/login", {
            "login": "admin", "password": "test-export-settings",
        })[0], 200)

    def tearDown(self):
        self.server.shutdown()
        self.server.server_close()
        self.server.service.close()
        self.env.stop()
        self.tmp.cleanup()

    def test_switch_persists_and_blocks_real_export(self):
        route = "/report/training/attendance"
        catalog_url = "/api/reports/catalog"
        export_url = "/api/reports/export?route=" + route
        status, payload = self.admin.request("GET", catalog_url)
        self.assertEqual(status, 200)
        self.assertTrue(next(row for row in payload["data"] if row["route"] == route)["export_enabled"])
        self.assertEqual(self.admin.request_raw("GET", export_url)[0], 200)

        status, payload = self.admin.request("POST", "/api/report-export-settings", {
            "route": route, "enabled": False,
        })
        self.assertEqual(status, 200, payload)
        self.assertFalse(next(row for row in self.admin.request("GET", catalog_url)[1]["data"]
                              if row["route"] == route)["export_enabled"])
        status, _, body = self.admin.request_raw("GET", export_url)
        self.assertEqual(status, 403)
        self.assertEqual(json.loads(body)["error"]["code"], "EXPORT_DISABLED")
        self.assertEqual(self.admin.request_raw("GET", "/api/export/report-engine?route=" + route)[0], 403)
        self.assertEqual(self.admin.request("GET", "/api/reports/run?route=" + route)[0], 200)
        self.assertEqual(self.server.service.db.execute(
            "SELECT enabled FROM report_export_settings WHERE route=?", (route,)
        ).fetchone()[0], 0)

        status, payload = self.admin.request("POST", "/api/report-export-settings", {
            "all": True, "enabled": True,
        })
        self.assertEqual(status, 200, payload)
        self.assertEqual(payload["data"]["routes_updated"], len(self.admin.request("GET", catalog_url)[1]["data"]))
        self.assertEqual(self.admin.request_raw("GET", export_url)[0], 200)

    def test_only_admin_can_change_settings(self):
        branch = self.admin.request("POST", "/api/branch-manager/branches", {
            "code": "EXPORT-QA", "name": "Export QA",
        })[1]["data"]
        status, payload = self.admin.request("POST", "/api/teachers", {
            "full_name": "Export Teacher", "username": "export_teacher",
            "email": "export_teacher@example.test", "password": "test-export-settings", "branch_id": branch["id"],
        })
        self.assertEqual(status, 201, payload)
        teacher = ApiClient(self.server)
        self.assertEqual(teacher.request("POST", "/api/auth/login", {
            "login": "export_teacher", "password": "test-export-settings",
        })[0], 200)
        status, payload = teacher.request("POST", "/api/report-export-settings", {
            "all": True, "enabled": False,
        })
        self.assertEqual(status, 403, payload)
        self.assertEqual(payload["error"]["code"], "FORBIDDEN")
        self.assertTrue(all(item["export_enabled"] for item in self.admin.request("GET", "/api/reports/catalog")[1]["data"]))

    def test_teacher_hours_report_ignores_another_teacher_id(self):
        branch = self.admin.request("POST", "/api/branch-manager/branches", {
            "code": "REPORT-SCOPE-QA", "name": "Report scope QA",
        })[1]["data"]
        created = []
        for name, username in (("Report Scope Teacher One", "report_scope_teacher_one"),
                               ("Report Scope Teacher Two", "report_scope_teacher_two")):
            status, payload = self.admin.request("POST", "/api/teachers", {
                "full_name": name,
                "username": username,
                "email": username + "@example.test",
                "password": "test-export-settings",
                "branch_id": branch["id"],
            })
            self.assertEqual(status, 201, payload)
            created.append(payload["data"])

        teacher = ApiClient(self.server)
        self.assertEqual(teacher.request("POST", "/api/auth/login", {
            "login": created[0]["username"], "password": "test-export-settings",
        })[0], 200)

        route = "/report/teacher/sth/index"
        query = urlencode({"route": route, "teacher_id": created[1]["id"]})
        status, payload = teacher.request("GET", "/api/reports/run?" + query)
        self.assertEqual(status, 200, payload)
        self.assertEqual([row["giao_vien"] for row in payload["data"]["rows"]], [created[0]["full_name"]])

        status, _, body = teacher.request_raw("GET", "/api/reports/export?" + query)
        self.assertEqual(status, 200)
        csv_text = body.decode("utf-8-sig")
        self.assertIn(created[0]["full_name"], csv_text)
        self.assertNotIn(created[1]["full_name"], csv_text)


if __name__ == "__main__":
    unittest.main()
