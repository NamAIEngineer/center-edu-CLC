"""Public form submissions create real leads and respect admin form limits."""
from __future__ import annotations

import json
import os
import tempfile
import threading
import unittest
from pathlib import Path
from unittest.mock import patch

from app import create_server
from modules.branch_manager import Actor
from test_app import ApiClient


PNG_1PX = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9Z/h8AAAAASUVORK5CYII="


class RegistrationFormTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory(prefix="center-edu-form-")
        self.env = patch.dict(os.environ, {"CENTER_EDU_ADMIN_PASSWORD": "test-form-admin-password"})
        self.env.start()
        self.server = create_server(Path(self.tmp.name) / "production.sqlite3", "127.0.0.1", 0, production=True)
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        self.thread.start()
        self.admin = ApiClient(self.server)
        self.public = ApiClient(self.server)
        self.assertEqual(self.admin.request("POST", "/api/auth/login", {"login": "admin", "password": "test-form-admin-password"})[0], 200)
        branch = self.admin.request("POST", "/api/branch-manager/branches", {"code": "FORM-CENTER", "name": "Form Center"})
        self.assertEqual(branch[0], 201, branch)
        self.branch_id = branch[1]["data"]["id"]
        self.server.service.db.execute("INSERT INTO courses(code,name,level,active) VALUES('FORM-COURSE','English Basics','A1',1)")
        self.server.service.db.commit()
        self.course_id = self.server.service.db.execute("SELECT id FROM courses WHERE code='FORM-COURSE'").fetchone()[0]

    def tearDown(self):
        self.server.shutdown()
        self.server.server_close()
        self.server.service.close()
        self.env.stop()
        self.tmp.cleanup()

    def create_form(self, **changes):
        data = {"fullname": "Đăng ký học tiếng Anh", "description": "Tư vấn khóa học", "start_at": "2026-11-01", "number_of_people": 1, "status": "1"}
        data.update(changes)
        result = self.admin.request("POST", "/api/generated/screens", {"route": "/crm/event2/index", "data": data})
        self.assertEqual(result[0], 201, result)
        return result[1]["data"]["id"]

    def registration(self, **changes):
        data = {"fullname": "Nguyễn An", "phone": "0901234567", "email": "an@example.test", "course_id": self.course_id, "schedule": "Thứ 7", "address": "Hà Nội"}
        data.update(changes)
        return data

    def test_public_form_accepts_once_creates_lead_and_server_count(self):
        form_id = self.create_form()
        brand = {
            "name": "Hệ thống anh ngữ Quốc tế EasyUp English",
            "address": "175 Ngọc chi, Vĩnh Thanh, Hà Nội",
            "hotline": "0867678896",
            "website": "www.easyupenglish.edu.vn",
            "logo_data": PNG_1PX,
        }
        self.assertEqual(self.admin.request("POST", "/api/brand", brand)[0], 200)
        view = self.public.request("GET", f"/api/public/registration-forms/{form_id}")
        self.assertEqual(view[0], 200, view)
        self.assertEqual(view[1]["data"]["courses"][0]["id"], self.course_id)
        self.assertEqual(view[1]["data"]["center_name"], "Form Center")
        self.assertEqual(view[1]["data"]["center_brand"]["name"], brand["name"])
        self.assertEqual(view[1]["data"]["center_brand"]["logo_data"], PNG_1PX)
        accepted = self.public.request("POST", f"/api/public/registration-forms/{form_id}/submissions", self.registration())
        self.assertEqual(accepted[0], 201, accepted)
        self.assertEqual(self.public.request("POST", f"/api/public/registration-forms/{form_id}/submissions", self.registration())[0], 409)
        lead = self.server.service.db.execute("SELECT id,full_name,source,interested_course,branch_id FROM potential_customers WHERE source='Form đăng ký'").fetchone()
        self.assertEqual(tuple(lead)[1:], ("Nguyễn An", "Form đăng ký", "English Basics", self.branch_id))
        self.assertEqual(self.server.service.db.execute("SELECT branch_id FROM bm_entity_scopes WHERE entity='potential_customer' AND entity_id=?", (lead["id"],)).fetchone()[0], self.branch_id)
        listing = self.admin.request("GET", "/api/generated/screens?route=%2Fcrm%2Fevent2%2Findex")
        self.assertEqual(listing[0], 200, listing)
        display = listing[1]["data"]["records"][0]["display_data"]
        self.assertEqual(display["luot_ang_ky"], 1)
        self.assertEqual(display["link_ang_ky"], f"/get_form_register/{form_id}")

    def test_public_form_uses_brand_from_its_branch_tenant(self):
        form_id = self.create_form()
        first_brand = {
            "name": "Tenant A Brand", "address": "Address A", "hotline": "0900000001",
            "website": "www.tenant-a.example", "logo_data": "",
        }
        self.assertEqual(self.admin.request("POST", "/api/brand", first_brand)[0], 200)
        cursor = self.server.service.db.execute(
            "INSERT INTO bm_tenants(name) VALUES(?)", ("Tenant B Brand",)
        )
        tenant_id = int(cursor.lastrowid)
        branch_cursor = self.server.service.db.execute(
            "INSERT INTO bm_branches(tenant_id,code,name,status) VALUES(?,?,?,'active')",
            (tenant_id, "FORM-TENANT-B", "Other tenant branch"),
        )
        branch_id = int(branch_cursor.lastrowid)
        self.server.service.db.commit()
        self.server.service.branch_store.update_brand(Actor(999, tenant_id, "ADMIN"), {
            "name": "Tenant B Brand", "address": "Address B", "hotline": "0900000002",
            "website": "www.tenant-b.example", "logo_data": "",
        })
        record = self.server.service.db.execute(
            "SELECT data_json FROM generated_screen_records WHERE id=?", (form_id,)
        ).fetchone()
        form_data = json.loads(record["data_json"])
        form_data["branch_id"] = branch_id
        self.server.service.db.execute(
            "UPDATE generated_screen_records SET data_json=? WHERE id=?",
            (json.dumps(form_data, ensure_ascii=False), form_id),
        )
        self.server.service.db.commit()
        view = self.public.request("GET", f"/api/public/registration-forms/{form_id}")
        self.assertEqual(view[0], 200, view)
        self.assertEqual(view[1]["data"]["center_name"], "Other tenant branch")
        self.assertEqual(view[1]["data"]["center_brand"]["name"], "Tenant B Brand")

    def test_validation_closed_form_and_no_partial_write(self):
        bad_image = self.admin.request("POST", "/api/generated/screens", {
            "route": "/crm/event2/index",
            "data": {"fullname": "Bad image", "description": "x", "start_at": "2026-11-01", "image": "data:text/html;base64,PGgxPg==", "status": "1"},
        })
        self.assertEqual(bad_image[0], 400, bad_image)
        bad_limit = self.admin.request("POST", "/api/generated/screens", {
            "route": "/crm/event2/index",
            "data": {"fullname": "Bad limit", "description": "x", "start_at": "2026-11-01", "number_of_people": 0, "status": "1"},
        })
        self.assertEqual(bad_limit[0], 400, bad_limit)
        form_id = self.create_form(number_of_people=2)
        path = f"/api/public/registration-forms/{form_id}/submissions"
        self.assertEqual(self.public.request("POST", path, self.registration(email="bad"))[0], 400)
        self.assertEqual(self.public.request("POST", path, self.registration(phone="........."))[0], 400)
        self.assertEqual(self.public.request("POST", path, self.registration(course_id=99999))[0], 400)
        self.assertEqual(self.server.service.db.execute("SELECT COUNT(*) FROM registration_form_submissions").fetchone()[0], 0)
        self.assertEqual(self.server.service.db.execute("SELECT COUNT(*) FROM potential_customers").fetchone()[0], 0)
        closed_id = self.create_form(status="0")
        self.assertEqual(self.public.request("POST", f"/api/public/registration-forms/{closed_id}/submissions", self.registration())[0], 409)
        future_id = self.create_form(register_open_at="2099-01-01")
        self.assertEqual(self.public.request("POST", f"/api/public/registration-forms/{future_id}/submissions", self.registration())[0], 409)
        second = self.admin.request("POST", "/api/branch-manager/branches", {"code": "OTHER-CENTER", "name": "Other Center"})
        self.assertEqual(second[0], 201, second)
        no_scope = self.admin.request("POST", "/api/generated/screens", {
            "route": "/crm/event2/index",
            "data": {"fullname": "Missing branch", "description": "x", "start_at": "2026-11-01", "status": "1"},
        })
        self.assertEqual(no_scope[0], 400, no_scope)
        scoped_id = self.create_form(branch_id=second[1]["data"]["id"])
        self.assertEqual(self.public.request("GET", f"/api/public/registration-forms/{scoped_id}")[1]["data"]["center_name"], "Other Center")


if __name__ == "__main__":
    unittest.main()
