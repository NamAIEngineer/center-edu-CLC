from __future__ import annotations

import datetime as dt
import tempfile
import threading
import unittest
from pathlib import Path

from app import create_server
from test_app import ApiClient, TEST_PASSWORD


class FinanceContractBalanceTests(unittest.TestCase):
    def setUp(self) -> None:
        self.temp = tempfile.TemporaryDirectory(prefix="center-edu-contract-balance-")
        self.server = create_server(Path(self.temp.name) / "audit.sqlite3", "127.0.0.1", 0)
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        self.thread.start()
        self.admin = ApiClient(self.server)
        status, payload = self.admin.request("POST", "/api/auth/login", {
            "login": "admin", "password": TEST_PASSWORD,
        })
        self.assertEqual(status, 200, payload)

    def tearDown(self) -> None:
        self.server.shutdown()
        self.server.server_close()
        self.server.service.close()
        self.temp.cleanup()

    def test_payment_status_is_derived_and_contract_updates_are_versioned(self) -> None:
        yesterday = (dt.date.today() - dt.timedelta(days=1)).isoformat()
        status, created = self.admin.request("POST", "/api/finance/contracts", {
            "contract_code": "QA-BALANCE-001",
            "created_date": dt.date.today().isoformat(),
            "payment_due_date": yesterday,
            "total_amount": 1_000_000,
            "paid_amount": 250_000,
            "payment_status": "PAID",
        })
        self.assertEqual(status, 201, created)
        contract = created["data"]
        self.assertEqual((contract["paid_amount"], contract["debt_amount"], contract["payment_status"]),
                         (250_000, 750_000, "OVERDUE"))
        self.assertEqual(contract["version"], 1)

        status, filtered = self.admin.request("GET", "/api/finance/contracts?payment_status=OVERDUE")
        self.assertEqual(status, 200, filtered)
        self.assertIn(contract["id"], [row["id"] for row in filtered["data"]])

        status, updated = self.admin.request("POST", f"/api/finance/contracts/{contract['id']}", {
            "version": contract["version"],
            "paid_amount": 1_000_000,
            "payment_status": "PENDING",
        })
        self.assertEqual(status, 200, updated)
        self.assertEqual((updated["data"]["paid_amount"], updated["data"]["debt_amount"], updated["data"]["payment_status"]),
                         (1_000_000, 0, "PAID"))
        self.assertEqual(updated["data"]["version"], 2)

        status, stale = self.admin.request("POST", f"/api/finance/contracts/{contract['id']}", {
            "version": contract["version"], "note": "Ghi đè từ bản ghi cũ",
        })
        self.assertEqual(status, 409, stale)
        self.assertEqual(stale["error"]["code"], "CONFLICT")
        unchanged = (self.admin.request("GET", f"/api/finance/contracts/{contract['id']}")[1]["data"])
        self.assertNotEqual(unchanged["note"], "Ghi đè từ bản ghi cũ")

        status, no_token = self.admin.request("POST", f"/api/finance/contracts/{contract['id']}", {"note": "Thiếu token"})
        self.assertEqual(status, 428, no_token)
        self.assertEqual(no_token["error"]["code"], "CONCURRENCY_TOKEN_REQUIRED")

    def test_due_status_is_recomputed_after_the_due_date_passes(self) -> None:
        tomorrow = (dt.date.today() + dt.timedelta(days=1)).isoformat()
        status, created = self.admin.request("POST", "/api/finance/contracts", {
            "contract_code": "QA-BALANCE-002",
            "created_date": dt.date.today().isoformat(),
            "payment_due_date": tomorrow,
            "total_amount": 900_000,
            "paid_amount": 100_000,
        })
        self.assertEqual(status, 201, created)
        self.assertEqual(created["data"]["payment_status"], "PARTIAL")

        contract_id = created["data"]["id"]
        service = self.server.service
        service.db.execute(
            "UPDATE finance_contracts SET payment_due_date=? WHERE id=?",
            ((dt.date.today() - dt.timedelta(days=1)).isoformat(), contract_id),
        )
        service.db.commit()
        detail = self.admin.request("GET", f"/api/finance/contracts/{contract_id}")[1]["data"]
        self.assertEqual(detail["payment_status"], "OVERDUE")
        status, filtered = self.admin.request("GET", "/api/finance/contracts?payment_status=OVERDUE")
        self.assertEqual(status, 200, filtered)
        self.assertIn(contract_id, [row["id"] for row in filtered["data"]])

    def _create_contract_fixture(self, prefix: str):
        service = self.server.service
        actor = service.db.execute("SELECT * FROM users WHERE username='admin'").fetchone()
        branch = service.db.execute("SELECT id FROM bm_branches WHERE status='active' ORDER BY id LIMIT 1").fetchone()
        self.assertIsNotNone(branch)
        course = service.add_course(actor, {
            "code": f"{prefix}-COURSE", "name": f"{prefix} Course", "sessions_count": 4,
            "fee_method": "Theo khóa", "daily_evaluation": "QA daily evaluation",
        })
        student = service.add_student(actor, {
            "student_code": f"{prefix}-STUDENT", "full_name": f"{prefix} Student",
            "email": f"{prefix.lower()}@example.test", "branch_id": branch["id"],
        })
        classroom = service.create_class_workflow(actor, {
            "branch_id": branch["id"], "course_id": course["id"], "code": f"{prefix}-CLASS",
            "name": f"{prefix} Class", "sessions_count": 4, "start_date": dt.date.today().isoformat(),
            "sessions": [], "student_ids": [],
        })["class"]
        contract = service.add_finance_contract(actor, {
            "contract_code": f"{prefix}-CONTRACT", "student_id": student["id"],
            "course_id": course["id"], "created_date": dt.date.today().isoformat(),
            "total_amount": 1_000_000, "paid_amount": 0,
        })
        return course, student, classroom, contract

    def test_contract_class_enrollment_and_link_roll_back_together_on_conflict(self) -> None:
        _, student, classroom, contract = self._create_contract_fixture("QA-ATOMIC-CLASS")
        contract_id = contract["id"]
        service = self.server.service
        service.db.execute(
            f"CREATE TRIGGER force_class_contract_conflict AFTER INSERT ON enrollments "
            f"WHEN NEW.class_id={int(classroom['id'])} AND NEW.student_id={int(student['id'])} "
            f"BEGIN UPDATE finance_contracts SET version=version+1 WHERE id={int(contract_id)}; END"
        )
        service.db.commit()
        status, conflict = self.admin.request("POST", f"/api/finance/contracts/{contract_id}/add-class", {
            "course_id": classroom["course_id"], "class_id": classroom["id"],
            "start_date": dt.date.today().isoformat(), "version": contract["version"],
        })
        self.assertEqual(status, 409, conflict)
        self.assertEqual(conflict["error"]["code"], "CONFLICT")
        self.assertEqual(service.db.execute(
            "SELECT COUNT(*) FROM enrollments WHERE class_id=? AND student_id=?",
            (classroom["id"], student["id"]),
        ).fetchone()[0], 0)
        unchanged = self.admin.request("GET", f"/api/finance/contracts/{contract_id}")[1]["data"]
        self.assertEqual((unchanged["class_id"], unchanged["version"]), (None, contract["version"]))
        service.db.execute("DROP TRIGGER force_class_contract_conflict")
        service.db.commit()
        status, result = self.admin.request("POST", f"/api/finance/contracts/{contract_id}/add-class", {
            "course_id": classroom["course_id"], "class_id": classroom["id"],
            "start_date": dt.date.today().isoformat(), "version": contract["version"],
        })
        self.assertEqual(status, 201, result)
        self.assertEqual(result["data"]["contract"]["class_id"], classroom["id"])
        self.assertEqual(result["data"]["enrollment"]["student_id"], student["id"])

    def test_contract_refund_record_and_status_roll_back_together_on_conflict(self) -> None:
        _, _, _, contract = self._create_contract_fixture("QA-ATOMIC-REFUND")
        contract_id = contract["id"]
        service = self.server.service
        service.db.execute(
            f"CREATE TRIGGER force_refund_contract_conflict AFTER INSERT ON finance_reserves "
            f"BEGIN UPDATE finance_contracts SET version=version+1 WHERE id={int(contract_id)}; END"
        )
        service.db.commit()
        request = {
            "version": contract["version"], "reserve_code": "QA-ATOMIC-REFUND-ROW",
            "reserve_date": dt.date.today().isoformat(), "amount_or_days": 250_000,
            "status": "Đã hoàn trả", "note": "transaction test",
        }
        status, conflict = self.admin.request("POST", f"/api/finance/contracts/{contract_id}/refund", request)
        self.assertEqual(status, 409, conflict)
        self.assertEqual(service.db.execute("SELECT COUNT(*) FROM finance_reserves WHERE reserve_code=?", (request["reserve_code"],)).fetchone()[0], 0)
        unchanged = self.admin.request("GET", f"/api/finance/contracts/{contract_id}")[1]["data"]
        self.assertEqual((unchanged["contract_status"], unchanged["version"]), ("ACTIVE", contract["version"]))
        service.db.execute("DROP TRIGGER force_refund_contract_conflict")
        service.db.commit()
        status, result = self.admin.request("POST", f"/api/finance/contracts/{contract_id}/refund", request)
        self.assertEqual(status, 201, result)
        self.assertEqual(result["data"]["contract"]["contract_status"], "REFUNDED")
        self.assertEqual(result["data"]["reserve"]["contract_code"], contract["contract_code"])

    def test_contract_transfer_record_and_status_roll_back_together_on_conflict(self) -> None:
        _, source, _, contract = self._create_contract_fixture("QA-ATOMIC-XFER")
        service = self.server.service
        actor = service.db.execute("SELECT * FROM users WHERE username='admin'").fetchone()
        branch = service.db.execute("SELECT id FROM bm_branches WHERE status='active' ORDER BY id LIMIT 1").fetchone()
        recipient = service.add_student(actor, {
            "student_code": "QA-ATOMIC-XFER-TO", "full_name": "Transfer Recipient",
            "email": "qa-atomic-xfer-to@example.test", "branch_id": branch["id"],
        })
        contract_id = contract["id"]
        service.db.execute(
            f"CREATE TRIGGER force_transfer_contract_conflict AFTER INSERT ON finance_transfers "
            f"WHEN NEW.contract_id={int(contract_id)} "
            f"BEGIN UPDATE finance_contracts SET version=version+1 WHERE id={int(contract_id)}; END"
        )
        service.db.commit()
        request = {
            "version": contract["version"], "transfer_code": "QA-ATOMIC-XFER-ROW",
            "transfer_date": dt.date.today().isoformat(), "from_student_id": source["id"],
            "to_student_id": recipient["id"], "contract_id": contract_id,
            "status": "PROCESSED", "amount_received": 0,
        }
        status, conflict = self.admin.request("POST", "/api/finance/transfers", request)
        self.assertEqual(status, 409, conflict)
        self.assertEqual(service.db.execute("SELECT COUNT(*) FROM finance_transfers WHERE transfer_code=?", (request["transfer_code"],)).fetchone()[0], 0)
        unchanged = self.admin.request("GET", f"/api/finance/contracts/{contract_id}")[1]["data"]
        self.assertEqual((unchanged["contract_status"], unchanged["version"]), ("ACTIVE", contract["version"]))
        service.db.execute("DROP TRIGGER force_transfer_contract_conflict")
        service.db.commit()
        status, result = self.admin.request("POST", "/api/finance/transfers", request)
        self.assertEqual(status, 201, result)
        updated = self.admin.request("GET", f"/api/finance/contracts/{contract_id}")[1]["data"]
        self.assertEqual(updated["contract_status"], "TRANSFERRED")

    def test_transfer_list_uses_student_profiles_when_legacy_name_columns_are_empty(self) -> None:
        service = self.server.service
        actor = service.db.execute("SELECT * FROM users WHERE username='admin'").fetchone()
        branch = service.db.execute("SELECT id FROM bm_branches WHERE status='active' ORDER BY id LIMIT 1").fetchone()
        source = service.add_student(actor, {
            "student_code": "QA-XFER-PROFILE-FROM", "full_name": "Học viên chuyển từ hồ sơ",
            "date_of_birth": "2012-04-05", "phone": "0900000001",
            "email": "qa-xfer-from@example.test", "branch_id": branch["id"],
        })
        recipient = service.add_student(actor, {
            "student_code": "QA-XFER-PROFILE-TO", "full_name": "Học viên nhận từ hồ sơ",
            "date_of_birth": "2011-06-07", "phone": "0900000002",
            "email": "qa-xfer-to@example.test", "branch_id": branch["id"],
        })
        existing = {row[1] for row in service.db.execute("PRAGMA table_info(finance_transfers)")}
        for column in ("from_student_name", "to_student_name"):
            if column not in existing:
                service.db.execute(f"ALTER TABLE finance_transfers ADD COLUMN {column} TEXT NOT NULL DEFAULT ''")
        transfer = service.add_finance_transfer(actor, {
            "transfer_code": "QA-XFER-PROFILE-001", "transfer_date": dt.date.today().isoformat(),
            "from_student_id": source["id"], "to_student_id": recipient["id"],
            "amount_received": 250_000, "status": "PROCESSED",
        })
        service.db.execute(
            "UPDATE finance_transfers SET from_student_name='',to_student_name='' WHERE id=?",
            (transfer["id"],),
        )
        service.db.commit()

        status, response = self.admin.request("GET", "/api/finance/transfers?q=QA-XFER-PROFILE-001")
        self.assertEqual(status, 200, response)
        row = response["data"][0]
        self.assertEqual(row["from_student_name"], source["full_name"])
        self.assertEqual(row["to_student_name"], recipient["full_name"])
        self.assertEqual(
            (row["from_student_code"], row["from_student_date_of_birth"], row["from_student_phone"], row["from_student_email"]),
            (source["student_code"], "2012-04-05", "0900000001", "qa-xfer-from@example.test"),
        )
        self.assertEqual(
            (row["to_student_code"], row["to_student_date_of_birth"], row["to_student_phone"], row["to_student_email"]),
            (recipient["student_code"], "2011-06-07", "0900000002", "qa-xfer-to@example.test"),
        )


if __name__ == "__main__":
    unittest.main()
