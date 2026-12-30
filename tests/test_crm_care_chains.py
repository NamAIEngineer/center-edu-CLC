from __future__ import annotations

import tempfile
import threading
import unittest
from pathlib import Path

from app import connect, create_server
from test_app import ApiClient, TEST_PASSWORD


class CrmCareChainTests(unittest.TestCase):
    def setUp(self) -> None:
        self.tmp = tempfile.TemporaryDirectory()
        self.server = create_server(Path(self.tmp.name) / "crm-care-chains.sqlite3", "127.0.0.1", 0)
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        self.thread.start()
        self.admin = ApiClient(self.server)
        status, payload = self.admin.request("POST", "/api/auth/login", {
            "login": "admin", "password": TEST_PASSWORD,
        })
        self.assertEqual(status, 200, payload)
        status, branch = self.admin.request("POST", "/api/branch-manager/branches", {
            "code": "CRM-CARE-CHAIN-QA", "name": "CRM Care Chain QA",
        })
        self.assertEqual(status, 201, branch)
        self.branch_id = int(branch["data"]["id"])
        status, sale = self.admin.request("POST", "/api/staff", {
            "fullname": "Sale Care Chain QA", "username": "sale_care_chain_qa",
            "email": "sale-care-chain@example.test", "password": "CareChainQA123",
            "branch_id": self.branch_id, "roles": ["Nhân viên sale"],
        })
        self.assertEqual(status, 201, sale)
        self.sale_id = int(sale["data"]["id"])
        self.sale = ApiClient(self.server)
        status, response = self.sale.request("POST", "/api/auth/login", {
            "login": "sale_care_chain_qa", "password": "CareChainQA123",
        })
        self.assertEqual(status, 200, response)
        status, lead = self.admin.request("POST", "/api/potential-customers", {
            "full_name": "Care chain synthetic QA", "phone": "0900000101",
            "sale_owner_user_id": self.sale_id, "branch_id": self.branch_id,
        })
        self.assertEqual(status, 201, lead)
        self.lead = lead["data"]
        self.assertEqual(len(self.lead["care_chains"]), 1)
        self.assertEqual(self.lead["care_chains"][0]["followups"], [])
        self.initial_chain_id = self.lead["care_chains"][0]["id"]
        status, courses = self.admin.request("GET", "/api/courses")
        self.assertEqual(status, 200, courses)
        self.course = next(row for row in courses["data"] if row.get("active"))

    def tearDown(self) -> None:
        self.server.shutdown()
        self.server.server_close()
        self.server.service.close()
        self.tmp.cleanup()

    def _create_followup(self, client: ApiClient, **values: object) -> tuple[int, dict]:
        body = {"action_type": "CALL", "note": "Synthetic care chain event"}
        body.update(values)
        return client.request("POST", f"/api/potential-customers/{self.lead['id']}/followups", body)

    def test_initial_empty_chain_then_quick_followup_and_new_chain_persist_separately(self) -> None:
        next_at = "2026-12-30 14:30"
        chain_id = self.initial_chain_id
        self.assertEqual(self.lead["status"], "NEW", "creating the default empty chain must not mark the prospect contacted")

        status, appended = self._create_followup(
            self.sale,
            next_follow_up_at=next_at,
            action_at="2026-12-29",
            action_type="MESSAGE",
            outcome="Phụ huynh muốn nhận lịch học",
            course_id=self.course["id"],
            classification="VIP",
            satisfaction=5,
            note="QA care chain appended event",
        )
        self.assertEqual(status, 201, appended)
        detail = appended["data"]
        second_row = detail["followups"][0]
        self.assertEqual(second_row["care_chain_record_id"], chain_id)
        self.assertEqual(second_row["care_chain_id"], second_row["id"])
        self.assertEqual(second_row["action_at"], "2026-12-29")
        self.assertEqual(second_row["sale_owner_user_id"], self.sale_id)
        self.assertEqual(second_row["course_id"], self.course["id"])
        self.assertEqual(second_row["course_name"], self.course["name"])
        self.assertEqual(second_row["classification"], "VIP")
        self.assertEqual(second_row["satisfaction"], 5)
        self.assertEqual(detail["next_follow_up_at"], next_at)
        self.assertEqual(detail["care_chains"][0]["id"], chain_id)
        self.assertEqual(len(detail["care_chains"][0]["followups"]), 1)

        status, separate = self.sale.request(
            "POST", f"/api/potential-customers/{self.lead['id']}/care-chains", {
                "create_follow_up": True, "action_at": "2026-12-28", "action_type": "APPOINTMENT",
                "outcome": "Đã hẹn tư vấn", "note": "QA separate chain event",
            },
        )
        self.assertEqual(status, 201, separate)
        newest = separate["data"]["followups"][0]
        self.assertEqual(newest["care_chain_id"], newest["id"])
        self.assertNotEqual(newest["care_chain_record_id"], chain_id)
        self.assertEqual(len({row["care_chain_record_id"] for row in separate["data"]["followups"]}), 2)
        self.assertEqual(len(separate["data"]["care_chains"]), 2)
        admin_row = self.server.service.db.execute("SELECT * FROM users WHERE username='admin'").fetchone()
        report = self.server.service.generated_screen(admin_row, "/crm/opportunity_history")
        report_row = next(row["data"] for row in report["records"] if row["data"].get("note") == "QA care chain appended event")
        self.assertEqual(report_row["care_date"], "2026-12-29")
        self.assertEqual(report_row["sale_owner"], "Sale Care Chain QA")
        self.assertEqual(report_row["care_course"], self.course["name"])
        self.assertEqual(report_row["customer_type"], "VIP")
        self.assertEqual(report_row["satisfaction_rating"], 5)

    def test_chain_endpoint_rejects_invalid_toggle_without_mutating_the_prospect(self) -> None:
        before = self.server.service.db.execute(
            "SELECT COUNT(*) FROM potential_customer_care_chains WHERE potential_customer_id=?", (self.lead["id"],),
        ).fetchone()[0]
        status, response = self.sale.request(
            "POST", f"/api/potential-customers/{self.lead['id']}/care-chains", {"create_follow_up": "sometimes"},
        )
        self.assertEqual(status, 400, response)
        after = self.server.service.db.execute(
            "SELECT COUNT(*) FROM potential_customer_care_chains WHERE potential_customer_id=?", (self.lead["id"],),
        ).fetchone()[0]
        self.assertEqual(after, before)

    def test_duplicate_prospect_creation_rolls_back_without_adding_a_chain(self) -> None:
        status, response = self.admin.request("POST", "/api/potential-customers", {
            "full_name": "Duplicate care-chain QA", "customer_code": self.lead["customer_code"],
            "sale_owner_user_id": self.sale_id, "branch_id": self.branch_id,
        })
        self.assertEqual(status, 409, response)
        self.assertEqual(
            self.server.service.db.execute(
                "SELECT COUNT(*) FROM potential_customers WHERE customer_code=?", (self.lead["customer_code"],),
            ).fetchone()[0],
            1,
        )
        self.assertEqual(
            self.server.service.db.execute(
                "SELECT COUNT(*) FROM potential_customer_care_chains WHERE potential_customer_id=?", (self.lead["id"],),
            ).fetchone()[0],
            1,
        )

    def test_staff_cannot_change_sale_attribution_and_invalid_demo_fields_are_rejected(self) -> None:
        status, other = self.admin.request("POST", "/api/staff", {
            "fullname": "Other Sale Care Chain QA", "username": "sale_care_chain_other_qa",
            "email": "sale-care-chain-other@example.test", "password": "CareChainQA123",
            "branch_id": self.branch_id, "roles": ["Nhân viên sale"],
        })
        self.assertEqual(status, 201, other)
        other_id = int(other["data"]["id"])
        self.assertEqual(self._create_followup(self.sale, sale_owner_user_id=other_id)[0], 403)
        self.assertEqual(self._create_followup(self.sale, action_at="2026-02-30")[0], 400)
        self.assertEqual(self._create_followup(self.sale, classification="Unknown")[0], 400)
        self.assertEqual(self._create_followup(self.sale, satisfaction=0)[0], 400)
        self.assertEqual(self._create_followup(self.sale, course_id=999999)[0], 400)

    def test_followup_metadata_migration_preserves_existing_rows(self) -> None:
        legacy_path = Path(self.tmp.name) / "crm-care-chains.sqlite3"
        db = self.server.service.db
        db.execute("DELETE FROM potential_customer_care_chains WHERE potential_customer_id=?", (self.lead["id"],))
        root = db.execute(
            "INSERT INTO potential_customer_followups(potential_customer_id,action_type,note,created_by,action_at,sale_owner_user_id) "
            "VALUES(?,?,?,?,?,?)",
            (self.lead["id"], "CALL", "existing root history", self.sale_id, "2026-12-28", self.sale_id),
        )
        root_id = int(root.lastrowid)
        db.execute("UPDATE potential_customer_followups SET care_chain_id=? WHERE id=?", (root_id, root_id))
        db.execute(
            "INSERT INTO potential_customer_followups(potential_customer_id,action_type,note,created_by,action_at,sale_owner_user_id,care_chain_id) "
            "VALUES(?,?,?,?,?,?,?)",
            (self.lead["id"], "MESSAGE", "existing child history", self.sale_id, "2026-12-29", self.sale_id, root_id),
        )
        db.commit()

        migrated = connect(legacy_path)
        columns = {row[1] for row in migrated.execute("PRAGMA table_info(potential_customer_followups)")}
        self.assertTrue({"care_chain_id", "action_at", "sale_owner_user_id", "course_id", "course_name", "classification", "satisfaction"}.issubset(columns))
        rows = migrated.execute(
            "SELECT id,note,care_chain_id,care_chain_record_id FROM potential_customer_followups WHERE potential_customer_id=? ORDER BY id",
            (self.lead["id"],),
        ).fetchall()
        self.assertEqual([row["note"] for row in rows], ["existing root history", "existing child history"])
        self.assertEqual(rows[0]["care_chain_id"], root_id)
        self.assertEqual(rows[1]["care_chain_id"], root_id)
        self.assertIsNotNone(rows[0]["care_chain_record_id"])
        self.assertEqual(rows[0]["care_chain_record_id"], rows[1]["care_chain_record_id"])
        chain_count = migrated.execute(
            "SELECT COUNT(*) FROM potential_customer_care_chains WHERE potential_customer_id=?", (self.lead["id"],),
        ).fetchone()[0]
        self.assertEqual(chain_count, 1)
        migrated.close()

        migrated_again = connect(legacy_path)
        self.assertEqual(
            migrated_again.execute("SELECT COUNT(*) FROM potential_customer_care_chains WHERE potential_customer_id=?", (self.lead["id"],)).fetchone()[0],
            1,
            "reopening a database must not duplicate migrated care chains",
        )
        migrated_again.close()

    def test_migration_creates_one_unattributed_empty_chain_for_legacy_prospect(self) -> None:
        legacy_path = Path(self.tmp.name) / "crm-care-chains.sqlite3"
        db = self.server.service.db
        db.execute("DELETE FROM potential_customer_care_chains WHERE potential_customer_id=?", (self.lead["id"],))
        db.commit()

        migrated = connect(legacy_path)
        rows = migrated.execute(
            "SELECT status,sale_owner_user_id,created_by,legacy_key FROM potential_customer_care_chains "
            "WHERE potential_customer_id=?",
            (self.lead["id"],),
        ).fetchall()
        self.assertEqual(len(rows), 1)
        self.assertEqual(rows[0]["status"], "ACTIVE")
        self.assertEqual(rows[0]["sale_owner_user_id"], self.sale_id)
        self.assertIsNone(rows[0]["created_by"], "migration must not invent a creator for legacy customers")
        self.assertEqual(rows[0]["legacy_key"], f"default:{self.lead['id']}")
        migrated.close()

        migrated_again = connect(legacy_path)
        self.assertEqual(
            migrated_again.execute(
                "SELECT COUNT(*) FROM potential_customer_care_chains WHERE potential_customer_id=?",
                (self.lead["id"],),
            ).fetchone()[0],
            1,
        )
        migrated_again.close()


if __name__ == "__main__":
    unittest.main()
