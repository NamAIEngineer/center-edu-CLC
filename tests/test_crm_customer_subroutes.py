import sqlite3
import unittest

from modules import crm_routes


class Service:
    def __init__(self):
        self.db = sqlite3.connect(":memory:")
        self.db.row_factory = sqlite3.Row
        self.db.executescript("""
        CREATE TABLE potential_customers(id INTEGER PRIMARY KEY,full_name TEXT,customer_code TEXT,branch TEXT,date_of_birth TEXT,phone TEXT,email TEXT,source TEXT,sale_owner TEXT,sale_assistant TEXT,status TEXT,tag TEXT,interested_course TEXT,care_course TEXT,note TEXT,deleted_at TEXT);
        CREATE TABLE users(id INTEGER PRIMARY KEY,full_name TEXT);
        CREATE TABLE courses(id INTEGER PRIMARY KEY,code TEXT);
        CREATE TABLE potential_customer_followups(id INTEGER PRIMARY KEY,potential_customer_id INTEGER,action_type TEXT,outcome TEXT,note TEXT,next_follow_up_at TEXT,created_by INTEGER,created_at TEXT,care_chain_id INTEGER,action_at TEXT,sale_owner_user_id INTEGER,course_id INTEGER,course_name TEXT DEFAULT '',classification TEXT DEFAULT '',satisfaction INTEGER);
        """)

    @staticmethod
    def _crm_raw_route_scope(actor, *, for_create=False, requested_branch_id=None):
        return crm_routes.RouteRecordScope(
            tenant_id=1,
            include_legacy_tenant_one=True,
            create_branch_id=(int(requested_branch_id) if requested_branch_id else 1) if for_create else None,
        )

    generated_screen = add_generated_record = update_generated_record = delete_generated_record = export_generated_screen = lambda *a, **k: {}


class CustomerSubrouteTests(unittest.TestCase):
    def setUp(self):
        self.service = Service()
        crm_routes.register(None, self.service)
        self.actor = {"role": "ADMIN", "full_name": "QA"}

    def test_raw_crud_soft_delete(self):
        row = self.service.add_generated_record(self.actor, "/crm/customer/raw", {"data": {"full_name": "Raw QA", "source": "Form"}})
        self.assertEqual(self.service.generated_screen(self.actor, "/crm/customer/raw")["records"][0]["data"]["full_name"], "Raw QA")
        self.service.update_generated_record(self.actor, "/crm/customer/raw", row["id"], {"data": {"full_name": "Edited QA", "source": "Event"}})
        self.assertEqual(self.service.generated_screen(self.actor, "/crm/customer/raw")["records"][0]["data"]["full_name"], "Edited QA")
        current = self.service.generated_screen(self.actor, "/crm/customer/raw")["records"][0]["data"]
        with self.assertRaisesRegex(RuntimeError, "CONCURRENCY_TOKEN_REQUIRED"):
            self.service.delete_generated_record(self.actor, "/crm/customer/raw", row["id"])
        with self.assertRaisesRegex(RuntimeError, "CONFLICT"):
            self.service.delete_generated_record(self.actor, "/crm/customer/raw", row["id"], expected_updated_at="stale")
        self.service.delete_generated_record(self.actor, "/crm/customer/raw", row["id"], expected_updated_at=current["updated_at"])
        self.assertEqual(self.service.generated_screen(self.actor, "/crm/customer/raw")["records"], [])

    def test_raw_intake_profile_round_trips_and_clears_multiselects(self):
        row = self.service.add_generated_record(self.actor, "/crm/customer/raw", {"data": {
            "full_name": "Synthetic raw intake QA", "english_name": "QA Learner",
            "city": "Hà Nội", "district": "Phường Ba Đình", "school": "QA School",
            "class_learned": "6A", "interested_courses": ["English Foundation", "IELTS QA"],
            "study_purposes": ["IELTS", "SAT"], "source_type": "Referral QA", "source_id": "REF-QA-01",
            "parent_name": "Synthetic Parent One", "parent_phone": "0900000001",
            "parent_email": "parent1@example.test", "parent_address": "QA address",
            "other_parent_name": "Synthetic Parent Two", "other_parent_email": "parent2@example.test",
        }})
        self.assertEqual(row["interested_courses"], ["English Foundation", "IELTS QA"])
        self.assertEqual(row["study_purposes"], ["IELTS", "SAT"])
        self.assertEqual(row["parent_name"], "Synthetic Parent One")
        self.assertEqual(row["other_parent_name"], "Synthetic Parent Two")

        updated = self.service.update_generated_record(self.actor, "/crm/customer/raw", row["id"], {"data": {
            "interested_courses": [], "study_purposes": [], "parent_name": "", "parent_email": "",
        }})
        self.assertEqual(updated["interested_courses"], [])
        self.assertEqual(updated["study_purposes"], [])
        self.assertEqual(updated["parent_name"], "")
        self.assertEqual(updated["parent_email"], "")

    def test_raw_intake_multiselect_validation_is_bounded_and_typed(self):
        with self.assertRaisesRegex(ValueError, "phải là một danh sách"):
            self.service.add_generated_record(self.actor, "/crm/customer/raw", {"data": {
                "full_name": "Synthetic invalid QA", "interested_courses": "English Foundation",
            }})
        with self.assertRaisesRegex(ValueError, "tối đa 20 mục"):
            self.service.add_generated_record(self.actor, "/crm/customer/raw", {"data": {
                "full_name": "Synthetic too many QA", "interested_courses": [f"Course {index}" for index in range(21)],
            }})
        with self.assertRaisesRegex(ValueError, "chỉ nhận văn bản"):
            self.service.add_generated_record(self.actor, "/crm/customer/raw", {"data": {
                "full_name": "Synthetic non-text QA", "study_purposes": ["IELTS", 5],
            }})

    def test_raw_store_fails_closed_without_scope_or_resolved_branch(self):
        store = crm_routes.CRMRoutesStore(self.service.db)
        with self.assertRaisesRegex(PermissionError, "authenticated tenant scope"):
            store.list("/crm/customer/raw", role="ADMIN")
        with self.assertRaisesRegex(PermissionError, "resolved tenant branch"):
            store.create(
                "/crm/customer/raw", role="ADMIN", created_by="QA", data={"full_name": "Raw QA"},
                scope=crm_routes.RouteRecordScope(tenant_id=1, include_legacy_tenant_one=True),
            )

    def test_history_join_sequence_and_read_only(self):
        self.service.db.execute("INSERT INTO users VALUES(1,'Staff QA')")
        self.service.db.execute("INSERT INTO potential_customers(id,full_name,customer_code,branch,date_of_birth,phone,email,source,sale_owner,sale_assistant,status,tag,interested_course,care_course,note,deleted_at) VALUES(1,'Student QA','C-1','Center QA','2000-01-01','0900','a@b','Form','Sale QA','Assistant QA','CONTACTED','Tag QA','Course QA','Care QA','Note QA',NULL)")
        self.service.db.execute("INSERT INTO potential_customer_followups(id,potential_customer_id,action_type,outcome,note,next_follow_up_at,created_by,created_at) VALUES(1,1,'CALL','OK','Called','2026-11-15 10:00',1,'2026-11-10 09:00')")
        self.service.db.execute("INSERT INTO potential_customer_followups(id,potential_customer_id,action_type,outcome,note,next_follow_up_at,created_by,created_at) VALUES(2,1,'MESSAGE','OK','Messaged',NULL,1,'2026-11-10 09:00')")
        rows = self.service.generated_screen(self.actor, "/crm/opportunity_history")["records"]
        self.assertEqual([row["data"]["care_number"] for row in rows], [2, 1])
        self.assertEqual(rows[0]["data"]["performed_by"], "Staff QA")
        self.assertNotIn("care_status", rows[0]["data"])
        with self.assertRaises(PermissionError):
            self.service.add_generated_record(self.actor, "/crm/opportunity_history", {"data": {}})


if __name__ == "__main__":
    unittest.main()
